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
  getQueueStatusForPlayer,
  joinMatchmakingQueue,
  leaveMatchmakingQueue,
  listSearchingPlayerIds,
  releaseMatchReservation,
  runMatchmakingCycle,
} from "../matchmaking/queue.service";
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

let ioInstance: TypedSocketServer | null = null;
let matchmakingInterval: NodeJS.Timeout | null = null;

export function getSocketServer(): TypedSocketServer | null {
  return ioInstance;
}

export function broadcastPresence(snapshot: PresenceSnapshot): void {
  if (!ioInstance) return;
  ioInstance.emit(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, snapshot);
  ioInstance.emit(SOCKET_EVENTS.TEAM_PRESENCE_UPDATED, { byTeam: snapshot.byTeam });
}

async function dispatchMatchmakingCycle(): Promise<void> {
  if (!ioInstance) return;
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

  return io;
}

export function stopSocketBackgroundTasks(): void {
  if (matchmakingInterval) {
    clearInterval(matchmakingInterval);
    matchmakingInterval = null;
  }
}
