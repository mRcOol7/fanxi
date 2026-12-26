import { randomUUID } from "crypto";
import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { z } from "zod";
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type InterServerEvents,
  type PresenceSnapshot,
  type ServerToClientEvents,
  type SocketData,
} from "@fanxi/shared";
import { env } from "../config/env";
import {
  ensureRedisConnected,
  isRedisReady,
  isRedisTransientError,
} from "../config/redis";
import { consumeRateLimit } from "../middleware/rate-limit.middleware";
import {
  recordEventBurst,
  recordInvalidSubmission,
} from "../services/fair-play.service";
import {
  getQueueStatusForPlayer,
  joinMatchmakingQueue,
  leaveMatchmakingQueue,
  listSearchingPlayerIds,
  releaseMatchReservation,
  runMatchmakingCycle,
} from "../matchmaking/queue.service";
import {
  cancelFriendRoom,
  connectToFriendLobby,
  leaveFriendRoom,
  markPlayerDisconnectedInFriendRoom,
  markPlayerReconnectedInFriendRoom,
  setFriendReady,
  tickFriendRooms,
  toPublicFriendRoomState,
  type InternalFriendRoom,
} from "../matchmaking/friend-room.service";
import {
  cancelMatchRoom,
  cancelPendingRematchOnLeave,
  cancelRematch,
  formatRematchForViewer,
  forfeitMatchRoom,
  joinAndReadyMatchRoom,
  markPlayerDisconnectedInMatch,
  markPlayerReconnectedInMatch,
  requestRematch,
  respondRematch,
  selectBattingStrategy,
  submitDeliveryAnswer,
  submitTossCall,
  submitTossDecision,
  tickActiveMatchRooms,
  tickActiveRematches,
  toPublicMatchState,
  type MultiplayerRoomRecord,
} from "../matchmaking/room.service";
import {
  getPresenceSnapshot,
  heartbeatPlayerSocket,
  registerPlayerSocket,
  unregisterPlayerSocket,
} from "../services/presence.service";
import { findValidSession } from "../services/session.service";
import { parseCookies, SESSION_COOKIE_NAME } from "../utils/cookies";
import { logger } from "../utils/logger";

export type TypedSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const joinQueueSchema = z.object({
  category: z.string().trim().min(1).max(40),
  difficultyMode: z.enum(["Standard", "Advanced"]),
});

const releaseMatchSchema = z.object({
  matchId: z.string().trim().min(1).max(80),
});

const matchIdSchema = z.object({
  matchId: z.string().trim().min(1).max(80),
});

const tossCallSchema = z.object({
  matchId: z.string().trim().min(1).max(80),
  side: z.enum(["heads", "tails"]),
});

const tossDecisionSchema = z.object({
  matchId: z.string().trim().min(1).max(80),
  choice: z.enum(["bat", "bowl"]),
});

const selectStrategySchema = z.object({
  matchId: z.string().trim().min(1).max(80),
  strategy: z.enum(["defensive", "balanced", "aggressive"]),
});

const submitAnswerSchema = z.object({
  matchId: z.string().trim().min(1).max(80),
  deliveryId: z.string().trim().min(1).max(60),
  optionTempId: z.string().trim().min(1).max(60),
});

const rematchRespondSchema = z.object({
  matchId: z.string().trim().min(1).max(80),
  accept: z.boolean(),
});

const friendRoomCodeSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
});

const friendReadySchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  ready: z.boolean(),
});

let ioInstance: TypedSocketServer | null = null;
let matchmakingInterval: NodeJS.Timeout | null = null;
let roomTickInterval: NodeJS.Timeout | null = null;
let isRoomTickRunning = false;
let isMatchmakingRunning = false;

export function emitFriendRoomState(room: InternalFriendRoom): void {
  if (!ioInstance) return;
  const now = Date.now();
  ioInstance
    .to(`player:${room.host.playerId}`)
    .emit(SOCKET_EVENTS.FRIEND_ROOM_STATE, toPublicFriendRoomState(room, room.host.playerId, now));
  if (room.guest) {
    ioInstance
      .to(`player:${room.guest.playerId}`)
      .emit(SOCKET_EVENTS.FRIEND_ROOM_STATE, toPublicFriendRoomState(room, room.guest.playerId, now));
  }
}

function emitMatchStateToParticipants(room: MultiplayerRoomRecord): void {
  if (!ioInstance) return;
  const now = Date.now();
  ioInstance
    .to(`player:${room.playerA.playerId}`)
    .emit(SOCKET_EVENTS.MATCH_STATE, toPublicMatchState(room, room.playerA.playerId, now));
  ioInstance
    .to(`player:${room.playerB.playerId}`)
    .emit(SOCKET_EVENTS.MATCH_STATE, toPublicMatchState(room, room.playerB.playerId, now));
}

async function dispatchRoomTickCycle(): Promise<void> {
  if (!ioInstance || isRoomTickRunning) return;
  if (!isRedisReady()) {
    void ensureRedisConnected().catch(() => {});
    return;
  }
  isRoomTickRunning = true;
  try {
    const changed = await tickActiveMatchRooms();
    for (const room of changed) {
      emitMatchStateToParticipants(room);
    }
    if (changed.some((r) => r.phase === "CANCELLED")) {
      const snapshot = await getPresenceSnapshot();
      broadcastPresence(snapshot);
    }

    const expiredRematches = await tickActiveRematches();
    for (const { room, record } of expiredRematches) {
      ioInstance.to(`player:${room.playerA.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
        matchId: room.matchId,
        rematch: formatRematchForViewer(record, "A"),
      });
      ioInstance.to(`player:${room.playerB.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
        matchId: room.matchId,
        rematch: formatRematchForViewer(record, "B"),
      });
    }

    const changedFriendRooms = await tickFriendRooms();
    for (const fRoom of changedFriendRooms) {
      emitFriendRoomState(fRoom);
    }
  } catch (err) {
    if (!isRedisTransientError(err)) {
      logger.warn(
        `dispatchRoomTickCycle error: ${err instanceof Error ? err.stack ?? err.message : String(err)}`,
      );
    }
  } finally {
    isRoomTickRunning = false;
  }
}

export function getSocketServer(): TypedSocketServer | null {
  return ioInstance;
}

export function broadcastPresence(snapshot: PresenceSnapshot): void {
  if (!ioInstance) return;
  ioInstance.emit(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, snapshot);
  ioInstance.emit(SOCKET_EVENTS.TEAM_PRESENCE_UPDATED, { byTeam: snapshot.byTeam });
}

export function broadcastTeamLeaderboardUpdated(payload: {
  updatedAtMs: number;
}): void {
  if (!ioInstance) return;
  ioInstance.emit(SOCKET_EVENTS.TEAM_LEADERBOARD_UPDATED, payload);
}

export function broadcastFanLeaderboardUpdated(payload: {
  category?: string;
  teamCodes?: string[];
  updatedAtMs: number;
}): void {
  if (!ioInstance) return;
  ioInstance.emit(SOCKET_EVENTS.FAN_LEADERBOARD_UPDATED, payload);
}

async function dispatchMatchmakingCycle(): Promise<void> {
  if (!ioInstance || isMatchmakingRunning) return;
  if (!isRedisReady()) {
    void ensureRedisConnected().catch(() => {});
    return;
  }
  isMatchmakingRunning = true;
  try {
    const pairs = await runMatchmakingCycle();
    for (const pair of pairs) {
      ioInstance
        .to(`player:${pair.playerA.playerId}`)
        .emit(SOCKET_EVENTS.MATCH_FOUND, pair.payloadA);
      ioInstance
        .to(`player:${pair.playerB.playerId}`)
        .emit(SOCKET_EVENTS.MATCH_FOUND, pair.payloadB);
    }

    if (pairs.length > 0) {
      const snapshot = await getPresenceSnapshot();
      broadcastPresence(snapshot);
    }

    const searchingIds = await listSearchingPlayerIds();
    for (const pid of searchingIds) {
      const status = await getQueueStatusForPlayer(pid);
      if (status) {
        ioInstance.to(`player:${pid}`).emit(SOCKET_EVENTS.QUEUE_STATUS, status);
      }
    }
  } catch {
    // Graceful no-op if Redis is temporarily unavailable
  } finally {
    isMatchmakingRunning = false;
  }
}

export function initializeSocketServer(httpServer: HttpServer): TypedSocketServer {
  const io: TypedSocketServer = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });
  ioInstance = io;

  // Authenticate using HTTP-only anonymous session cookie (never trust client-declared IDs)
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];

      if (rawToken) {
        const ctx = await findValidSession(rawToken);
        if (ctx) {
          socket.data.sessionId = ctx.sessionId;
          socket.data.playerId = ctx.playerId;
          socket.data.teamCode = ctx.stats.selectedTeamCode;
          socket.data.authenticated = true;
          socket.data.connectedAt = new Date().toISOString();
          return next();
        }
      }

      socket.data.sessionId = randomUUID();
      socket.data.playerId = null;
      socket.data.teamCode = null;
      socket.data.authenticated = false;
      socket.data.connectedAt = new Date().toISOString();
      return next();
    } catch {
      socket.data.sessionId = randomUUID();
      socket.data.playerId = null;
      socket.data.teamCode = null;
      socket.data.authenticated = false;
      socket.data.connectedAt = new Date().toISOString();
      return next();
    }
  });

  io.on("connection", (socket) => {
    const playerId = socket.data.playerId;
    logger.info(
      `Socket connected: ${socket.id} (authenticated=${socket.data.authenticated})`,
    );

    const readyPromise = (async () => {
      if (socket.data.authenticated && playerId) {
        await socket.join(`player:${playerId}`);
        try {
          const reconnectedRoom = await markPlayerReconnectedInMatch(playerId);
          if (reconnectedRoom) {
            emitMatchStateToParticipants(reconnectedRoom);
          }
          const reconnectedFriend = await markPlayerReconnectedInFriendRoom(playerId);
          if (reconnectedFriend) {
            emitFriendRoomState(reconnectedFriend);
          }
          const snapshot = await registerPlayerSocket(
            playerId,
            socket.id,
            socket.data.teamCode,
          );
          broadcastPresence(snapshot);
        } catch {
          // Ignore Redis transient errors
        }
      } else {
        try {
          const snapshot = await getPresenceSnapshot();
          socket.emit(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, snapshot);
        } catch {
          // ignore
        }
      }

      socket.emit(SOCKET_EVENTS.CONNECTION_ACK, {
        socketId: socket.id,
        authenticated: socket.data.authenticated,
        serverTime: new Date().toISOString(),
      });
    })();

    socket.on(SOCKET_EVENTS.PING, (payload) => {
      socket.emit(SOCKET_EVENTS.PONG, {
        clientTime: payload.clientTime,
        serverTime: Date.now(),
      });
    });

    socket.on(SOCKET_EVENTS.PRESENCE_HEARTBEAT, async () => {
      if (!socket.data.authenticated || !socket.data.playerId) return;
      await readyPromise;
      try {
        const snapshot = await heartbeatPlayerSocket(
          socket.data.playerId,
          socket.id,
          socket.data.teamCode,
        );
        socket.emit(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, snapshot);
      } catch {
        // ignore
      }
    });

    socket.on(SOCKET_EVENTS.JOIN_QUEUE, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.MATCHMAKING_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated anonymous session required to join matchmaking.",
        });
        return;
      }

      const parsed = joinQueueSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.MATCHMAKING_ERROR, {
          code: "INVALID_PAYLOAD",
          message: "Invalid matchmaking category or difficulty.",
        });
        return;
      }

      try {
        const rl = await consumeRateLimit({
          key: `socket:join_queue:p:${socket.data.playerId}`,
          maxRequests: 10,
          windowSeconds: 60,
        });
        if (!rl.allowed) {
          void recordEventBurst(socket.data.playerId, "join_queue");
          socket.emit(SOCKET_EVENTS.MATCHMAKING_ERROR, {
            code: "RATE_LIMITED",
            message: `Too many matchmaking attempts. Please try again in ${rl.retryAfterSeconds} seconds.`,
          });
          return;
        }

        const joined = await joinMatchmakingQueue(socket.data.playerId, parsed.data);
        socket.data.teamCode = joined.teamCode;
        io.to(`player:${socket.data.playerId}`).emit(SOCKET_EVENTS.QUEUE_JOINED, joined);
        const snapshot = await getPresenceSnapshot();
        broadcastPresence(snapshot);
        await dispatchMatchmakingCycle();
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCHMAKING_ERROR, {
          code: "JOIN_FAILED",
          message: err instanceof Error ? err.message : "Could not join matchmaking queue.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.LEAVE_QUEUE, async () => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      try {
        await leaveMatchmakingQueue(socket.data.playerId);
        const snapshot = await getPresenceSnapshot();
        broadcastPresence(snapshot);
      } catch {
        // ignore
      }
    });

    socket.on(SOCKET_EVENTS.DEV_RELEASE_MATCH, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = releaseMatchSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      try {
        const released = await releaseMatchReservation(
          socket.data.playerId,
          parsed.data.matchId,
        );
        if (released) {
          io.to(`player:${released.playerAId}`).emit(SOCKET_EVENTS.MATCH_CANCELLED, {
            matchId: parsed.data.matchId,
            reason: "Released for testing",
          });
          io.to(`player:${released.playerBId}`).emit(SOCKET_EVENTS.MATCH_CANCELLED, {
            matchId: parsed.data.matchId,
            reason: "Released for testing",
          });
        }
        const snapshot = await getPresenceSnapshot();
        broadcastPresence(snapshot);
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCHMAKING_ERROR, {
          code: "RELEASE_FAILED",
          message: err instanceof Error ? err.message : "Could not release match.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.JOIN_MATCH_ROOM, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated session required to join match room.",
        });
        return;
      }

      const parsed = matchIdSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "INVALID_PAYLOAD",
          message: "Invalid match ID.",
        });
        return;
      }

      try {
        const room = await joinAndReadyMatchRoom(
          parsed.data.matchId,
          socket.data.playerId,
          false,
        );
        await socket.join(`match:${room.matchId}`);
        socket.emit(
          SOCKET_EVENTS.MATCH_STATE,
          toPublicMatchState(room, socket.data.playerId),
        );
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "JOIN_ROOM_FAILED",
          message: err instanceof Error ? err.message : "Could not join match room.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.MATCH_READY, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated session required.",
        });
        return;
      }

      const parsed = matchIdSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "INVALID_PAYLOAD",
          message: "Invalid match ID.",
        });
        return;
      }

      try {
        const room = await joinAndReadyMatchRoom(
          parsed.data.matchId,
          socket.data.playerId,
          true,
        );
        await socket.join(`match:${room.matchId}`);
        emitMatchStateToParticipants(room);
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "MATCH_READY_FAILED",
          message: err instanceof Error ? err.message : "Could not mark ready.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.TOSS_CALL, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated session required.",
        });
        return;
      }

      const parsed = tossCallSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "INVALID_PAYLOAD",
          message: "Invalid coin toss call.",
        });
        return;
      }

      try {
        const room = await submitTossCall(
          parsed.data.matchId,
          socket.data.playerId,
          parsed.data.side,
        );
        emitMatchStateToParticipants(room);
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "TOSS_CALL_FAILED",
          message: err instanceof Error ? err.message : "Could not submit toss call.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.TOSS_DECISION, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated session required.",
        });
        return;
      }

      const parsed = tossDecisionSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "INVALID_PAYLOAD",
          message: "Invalid bat/bowl decision.",
        });
        return;
      }

      try {
        const room = await submitTossDecision(
          parsed.data.matchId,
          socket.data.playerId,
          parsed.data.choice,
        );
        emitMatchStateToParticipants(room);
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "TOSS_DECISION_FAILED",
          message: err instanceof Error ? err.message : "Could not submit decision.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.SELECT_STRATEGY, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated session required.",
        });
        return;
      }

      const parsed = selectStrategySchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "INVALID_PAYLOAD",
          message: "Invalid batting strategy.",
        });
        return;
      }

      try {
        const rl = await consumeRateLimit({
          key: `socket:strategy:p:${socket.data.playerId}`,
          maxRequests: 20,
          windowSeconds: 10,
        });
        if (!rl.allowed) {
          void recordEventBurst(socket.data.playerId, "select_strategy");
          socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
            code: "RATE_LIMITED",
            message: `Too many strategy requests. Please wait ${rl.retryAfterSeconds}s.`,
          });
          return;
        }

        const room = await selectBattingStrategy(
          parsed.data.matchId,
          socket.data.playerId,
          parsed.data.strategy,
        );
        emitMatchStateToParticipants(room);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not lock strategy.";
        void recordInvalidSubmission(socket.data.playerId, parsed.data.matchId, msg);
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "STRATEGY_FAILED",
          message: msg,
        });
      }
    });

    socket.on(SOCKET_EVENTS.SUBMIT_ANSWER, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated session required.",
        });
        return;
      }

      const parsed = submitAnswerSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "INVALID_PAYLOAD",
          message: "Invalid answer submission.",
        });
        return;
      }

      try {
        const rl = await consumeRateLimit({
          key: `socket:answer:p:${socket.data.playerId}`,
          maxRequests: 20,
          windowSeconds: 10,
        });
        if (!rl.allowed) {
          void recordEventBurst(socket.data.playerId, "submit_answer");
          socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
            code: "RATE_LIMITED",
            message: `Too many answer submissions. Please wait ${rl.retryAfterSeconds}s.`,
          });
          return;
        }

        const room = await submitDeliveryAnswer(
          parsed.data.matchId,
          socket.data.playerId,
          parsed.data.deliveryId,
          parsed.data.optionTempId,
        );
        emitMatchStateToParticipants(room);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not submit answer.";
        void recordInvalidSubmission(socket.data.playerId, parsed.data.matchId, msg);
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "ANSWER_FAILED",
          message: msg,
        });
      }
    });

    socket.on(SOCKET_EVENTS.FORFEIT_MATCH, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = matchIdSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      try {
        const room = await forfeitMatchRoom(parsed.data.matchId, socket.data.playerId);
        if (room) {
          emitMatchStateToParticipants(room);
          const snapshot = await getPresenceSnapshot();
          broadcastPresence(snapshot);
        }
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "FORFEIT_FAILED",
          message: err instanceof Error ? err.message : "Could not forfeit match.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.LEAVE_MATCH, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = matchIdSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      try {
        const room = await cancelMatchRoom(
          parsed.data.matchId,
          socket.data.playerId,
          "Opponent left the match before start.",
        );
        if (room) {
          emitMatchStateToParticipants(room);
          const snapshot = await getPresenceSnapshot();
          broadcastPresence(snapshot);
        }
      } catch {
        // ignore
      }
    });

    socket.on(SOCKET_EVENTS.REMATCH_REQUEST, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = matchIdSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      try {
        const { room, record } = await requestRematch(
          parsed.data.matchId,
          socket.data.playerId,
        );
        io.to(`player:${room.playerA.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
          matchId: room.matchId,
          rematch: formatRematchForViewer(record, "A"),
        });
        io.to(`player:${room.playerB.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
          matchId: room.matchId,
          rematch: formatRematchForViewer(record, "B"),
        });
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "REMATCH_FAILED",
          message: err instanceof Error ? err.message : "Could not request rematch.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.REMATCH_RESPOND, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = rematchRespondSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      try {
        const { room, record } = await respondRematch(
          parsed.data.matchId,
          socket.data.playerId,
          parsed.data.accept,
        );
        io.to(`player:${room.playerA.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
          matchId: room.matchId,
          rematch: formatRematchForViewer(record, "A"),
        });
        io.to(`player:${room.playerB.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
          matchId: room.matchId,
          rematch: formatRematchForViewer(record, "B"),
        });
      } catch (err) {
        socket.emit(SOCKET_EVENTS.MATCH_ERROR, {
          code: "REMATCH_FAILED",
          message: err instanceof Error ? err.message : "Could not respond to rematch.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.REMATCH_CANCEL, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = matchIdSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      try {
        const { room, record } = await cancelRematch(
          parsed.data.matchId,
          socket.data.playerId,
        );
        io.to(`player:${room.playerA.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
          matchId: room.matchId,
          rematch: formatRematchForViewer(record, "A"),
        });
        io.to(`player:${room.playerB.playerId}`).emit(SOCKET_EVENTS.REMATCH_STATE, {
          matchId: room.matchId,
          rematch: formatRematchForViewer(record, "B"),
        });
      } catch {
        // ignore
      }
    });

    socket.on(SOCKET_EVENTS.FRIEND_JOIN_LOBBY, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) {
        socket.emit(SOCKET_EVENTS.FRIEND_ROOM_ERROR, {
          code: "UNAUTHORIZED",
          message: "Authenticated session required.",
        });
        return;
      }
      const parsed = friendRoomCodeSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit(SOCKET_EVENTS.FRIEND_ROOM_ERROR, {
          code: "INVALID_CODE",
          message: "Invalid room code.",
        });
        return;
      }
      try {
        const room = await connectToFriendLobby(
          parsed.data.roomCode,
          socket.data.playerId,
        );
        await socket.join(`friend:${room.roomCode}`);
        emitFriendRoomState(room);
      } catch (err) {
        socket.emit(SOCKET_EVENTS.FRIEND_ROOM_ERROR, {
          code: "JOIN_LOBBY_FAILED",
          message: err instanceof Error ? err.message : "Could not join friend lobby.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.FRIEND_SET_READY, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = friendReadySchema.safeParse(rawPayload);
      if (!parsed.success) return;
      try {
        const room = await setFriendReady(
          parsed.data.roomCode,
          socket.data.playerId,
          parsed.data.ready,
        );
        emitFriendRoomState(room);
      } catch (err) {
        socket.emit(SOCKET_EVENTS.FRIEND_ROOM_ERROR, {
          code: "READY_FAILED",
          message: err instanceof Error ? err.message : "Could not update ready status.",
        });
      }
    });

    socket.on(SOCKET_EVENTS.FRIEND_LEAVE_ROOM, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = friendRoomCodeSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      try {
        const room = await leaveFriendRoom(
          parsed.data.roomCode,
          socket.data.playerId,
        );
        if (room) emitFriendRoomState(room);
      } catch {
        // ignore
      }
    });

    socket.on(SOCKET_EVENTS.FRIEND_CANCEL_ROOM, async (rawPayload) => {
      await readyPromise;
      if (!socket.data.authenticated || !socket.data.playerId) return;
      const parsed = friendRoomCodeSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      try {
        const room = await cancelFriendRoom(
          parsed.data.roomCode,
          socket.data.playerId,
        );
        emitFriendRoomState(room);
      } catch (err) {
        socket.emit(SOCKET_EVENTS.FRIEND_ROOM_ERROR, {
          code: "CANCEL_FAILED",
          message: err instanceof Error ? err.message : "Could not cancel room.",
        });
      }
    });

    socket.on("disconnect", async (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (${reason})`);
      await readyPromise;
      if (socket.data.authenticated && socket.data.playerId) {
        try {
          const { snapshot, fullyDisconnected } = await unregisterPlayerSocket(
            socket.data.playerId,
            socket.id,
          );
          if (fullyDisconnected) {
            await leaveMatchmakingQueue(socket.data.playerId);
            const disconnectedRoom = await markPlayerDisconnectedInMatch(
              socket.data.playerId,
            );
            if (disconnectedRoom) {
              emitMatchStateToParticipants(disconnectedRoom);
            }
            const disconnectedFriend = await markPlayerDisconnectedInFriendRoom(
              socket.data.playerId,
            );
            if (disconnectedFriend) {
              emitFriendRoomState(disconnectedFriend);
            }
            const cancelledRematch = await cancelPendingRematchOnLeave(
              socket.data.playerId,
            );
            if (cancelledRematch) {
              const { room, record } = cancelledRematch;
              io.to(`player:${room.playerA.playerId}`).emit(
                SOCKET_EVENTS.REMATCH_STATE,
                {
                  matchId: room.matchId,
                  rematch: formatRematchForViewer(record, "A"),
                },
              );
              io.to(`player:${room.playerB.playerId}`).emit(
                SOCKET_EVENTS.REMATCH_STATE,
                {
                  matchId: room.matchId,
                  rematch: formatRematchForViewer(record, "B"),
                },
              );
            }
            const updated = await getPresenceSnapshot();
            broadcastPresence(updated);
          } else {
            broadcastPresence(snapshot);
          }
        } catch {
          // ignore
        }
      }
    });
  });

  if (matchmakingInterval) {
    clearInterval(matchmakingInterval);
  }
  matchmakingInterval = setInterval(() => {
    void dispatchMatchmakingCycle();
  }, 1000);
  matchmakingInterval.unref();

  if (roomTickInterval) {
    clearInterval(roomTickInterval);
  }
  roomTickInterval = setInterval(() => {
    void dispatchRoomTickCycle();
  }, 250);
  roomTickInterval.unref();

  return io;
}

export function stopSocketBackgroundTasks(): void {
  if (matchmakingInterval) {
    clearInterval(matchmakingInterval);
    matchmakingInterval = null;
  }
  if (roomTickInterval) {
    clearInterval(roomTickInterval);
    roomTickInterval = null;
  }
}
