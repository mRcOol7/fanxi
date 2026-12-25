import { randomInt } from "crypto";
import type { FriendRoomPublicState } from "@fanxi/shared";
import { prisma } from "../config/database";
import { ensureRedisConnected, redis } from "../config/redis";
import { loadMatchQuestionSet } from "../game-engine";
import { AppError } from "../middleware/error.middleware";
import { createFriendMatchReservation } from "./room.service";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Excludes O, 0, I, 1
const ROOM_CODE_LENGTH = 6;
const FRIEND_ROOM_TTL_SECONDS = 600; // 10 minutes
const FRIEND_ROOM_TTL_MS = FRIEND_ROOM_TTL_SECONDS * 1000;
const LOBBY_DISCONNECT_GRACE_MS = 10_000;

const FRIEND_ROOMS_SET_KEY = "fanxi:friend:rooms";

function friendRoomKey(roomCode: string): string {
  return `fanxi:friend:room:${roomCode}`;
}

function friendPlayerKey(playerId: string): string {
  return `fanxi:friend:player:${playerId}`;
}

function activeMatchPlayerKey(playerId: string): string {
  return `fanxi:active_match:${playerId}`;
}

function queueEntryKey(playerId: string): string {
  return `fanxi:mm:entry:${playerId}`;
}

export interface InternalFriendPlayer {
  playerId: string;
  teamCode: string;
  connected: boolean;
  ready: boolean;
  disconnectedAtMs: number | null;
}

export interface InternalFriendRoom {
  roomCode: string;
  status: FriendRoomPublicState["status"];
  category: string;
  difficultyMode: "Standard" | "Advanced";
  rankedEligible: false;
  createdAtMs: number;
  expiresAtMs: number;
  host: InternalFriendPlayer;
  guest: InternalFriendPlayer | null;
  matchId: string | null;
  cancellationReason: string | null;
}

const roomLocks = new Map<string, Promise<unknown>>();

async function withRoomLock<T>(roomCode: string, fn: () => Promise<T>): Promise<T> {
  const prev = roomLocks.get(roomCode) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  roomLocks.set(roomCode, next);
  try {
    return await next;
  } finally {
    if (roomLocks.get(roomCode) === next) {
      roomLocks.delete(roomCode);
    }
  }
}

function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    code += ROOM_CODE_ALPHABET[randomInt(0, ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

async function enforceRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number,
  errorMessage: string,
): Promise<void> {
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSeconds);
  }
  if (count > maxRequests) {
    throw new AppError(errorMessage, 429);
  }
}

async function getFriendRoom(roomCode: string): Promise<InternalFriendRoom | null> {
  await ensureRedisConnected();
  const raw = await redis.get(friendRoomKey(roomCode));
  if (!raw) return null;
  return JSON.parse(raw) as InternalFriendRoom;
}

async function saveFriendRoom(room: InternalFriendRoom): Promise<void> {
  const ttlSec = Math.max(
    30,
    Math.ceil((room.expiresAtMs - Date.now()) / 1000) + 60,
  );
  await redis
    .multi()
    .set(friendRoomKey(room.roomCode), JSON.stringify(room), "EX", ttlSec)
    .sadd(FRIEND_ROOMS_SET_KEY, room.roomCode)
    .exec();
}

async function releaseRoomPlayers(room: InternalFriendRoom): Promise<void> {
  const multi = redis.multi();
  multi.del(friendPlayerKey(room.host.playerId));
  if (room.guest) {
    multi.del(friendPlayerKey(room.guest.playerId));
  }
  multi.srem(FRIEND_ROOMS_SET_KEY, room.roomCode);
  await multi.exec();
}

async function assertPlayerFreeForFriendRoom(playerId: string): Promise<void> {
  const [inQueue, inMatch, existingFriendCode] = await Promise.all([
    redis.get(queueEntryKey(playerId)),
    redis.get(activeMatchPlayerKey(playerId)),
    redis.get(friendPlayerKey(playerId)),
  ]);

  if (inQueue) {
    throw new AppError(
      "Leave public matchmaking before creating or joining a friend room.",
      409,
    );
  }
  if (inMatch) {
    throw new AppError(
      "Finish your active match before creating or joining a friend room.",
      409,
    );
  }
  if (existingFriendCode) {
    const existingRoom = await getFriendRoom(existingFriendCode);
    if (
      existingRoom &&
      existingRoom.status !== "CANCELLED" &&
      existingRoom.status !== "EXPIRED" &&
      Date.now() < existingRoom.expiresAtMs
    ) {
      if (
        existingRoom.status === "WAITING_FOR_FRIEND" &&
        existingRoom.host.playerId === playerId
      ) {
        existingRoom.status = "CANCELLED";
        existingRoom.cancellationReason =
          "Host left to create or join another room.";
        await saveFriendRoom(existingRoom);
        await releaseRoomPlayers(existingRoom);
      } else {
        throw new AppError(
          `You already have an active friend room (${existingFriendCode}).`,
          409,
        );
      }
    }
    await redis.del(friendPlayerKey(playerId));
  }
}

export async function hasActiveFriendRoom(playerId: string): Promise<boolean> {
  await ensureRedisConnected();
  const code = await redis.get(friendPlayerKey(playerId));
  if (!code) return false;
  const room = await getFriendRoom(code);
  if (
    room &&
    room.status !== "CANCELLED" &&
    room.status !== "EXPIRED" &&
    Date.now() < room.expiresAtMs
  ) {
    return true;
  }
  await redis.del(friendPlayerKey(playerId));
  return false;
}

export async function createFriendRoom(
  playerId: string,
  params: { category: string; difficultyMode: "Standard" | "Advanced" },
): Promise<InternalFriendRoom> {
  await ensureRedisConnected();

  await enforceRateLimit(
    `fanxi:rl:friend:create:${playerId}`,
    5,
    60,
    "Too many room creation attempts. Please wait a minute.",
  );

  await assertPlayerFreeForFriendRoom(playerId);

  const player = await prisma.anonymousPlayer.findUnique({
    where: { id: playerId },
    include: { selectedTeam: true },
  });
  if (!player?.selectedTeam) {
    throw new AppError("Please select an IPL team before creating a room.", 400);
  }

  // Validate approved question reserve exists for this category & difficulty
  await loadMatchQuestionSet({
    category: params.category,
    difficultyMode: params.difficultyMode,
    includeSuperOverReserve: true,
  });

  let roomCode = "";
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateRoomCode();
    const exists = await redis.exists(friendRoomKey(candidate));
    if (!exists) {
      roomCode = candidate;
      break;
    }
  }
  if (!roomCode) {
    throw new AppError("Unable to allocate a room code. Please try again.", 500);
  }

  const now = Date.now();
  const room: InternalFriendRoom = {
    roomCode,
    status: "WAITING_FOR_FRIEND",
    category: params.category,
    difficultyMode: params.difficultyMode,
    rankedEligible: false,
    createdAtMs: now,
    expiresAtMs: now + FRIEND_ROOM_TTL_MS,
    host: {
      playerId,
      teamCode: player.selectedTeam.code,
      connected: true,
      ready: false,
      disconnectedAtMs: null,
    },
    guest: null,
    matchId: null,
    cancellationReason: null,
  };

  await saveFriendRoom(room);
  await redis.set(friendPlayerKey(playerId), roomCode, "EX", FRIEND_ROOM_TTL_SECONDS);
  return room;
}

export async function getFriendRoomForViewer(
  rawCode: string,
  playerId: string,
): Promise<FriendRoomPublicState> {
  const roomCode = normalizeRoomCode(rawCode);
  const room = await getFriendRoom(roomCode);
  if (!room) {
    throw new AppError("Friend room not found or has expired.", 404);
  }

  const now = Date.now();
  if (
    now >= room.expiresAtMs &&
    room.status !== "CANCELLED" &&
    room.status !== "MATCH_STARTING"
  ) {
    room.status = "EXPIRED";
    room.cancellationReason = "Room expired after 10 minutes.";
    await saveFriendRoom(room);
    await releaseRoomPlayers(room);
  }

  const isHost = room.host.playerId === playerId;
  const isGuest = room.guest?.playerId === playerId;

  if (!isHost && !isGuest && room.status === "MATCH_STARTING") {
    throw new AppError("This friend room match has already started.", 409);
  }

  if (!isHost && !isGuest && room.guest !== null && room.status !== "CANCELLED" && room.status !== "EXPIRED") {
    throw new AppError("This friend room is already full.", 409);
  }

  return toPublicFriendRoomState(room, playerId, now);
}

export async function joinFriendRoom(
  rawCode: string,
  playerId: string,
  teamCode: string,
): Promise<InternalFriendRoom> {
  await ensureRedisConnected();
  const roomCode = normalizeRoomCode(rawCode);

  await enforceRateLimit(
    `fanxi:rl:friend:join:${playerId}`,
    10,
    60,
    "Too many join attempts. Please wait a minute.",
  );

  const team = await prisma.team.findFirst({
    where: { code: teamCode.toLowerCase(), isActive: true },
  });
  if (!team) {
    throw new AppError("Please select a valid IPL team.", 400);
  }

  return withRoomLock(roomCode, async () => {
    const room = await getFriendRoom(roomCode);
    if (!room) {
      throw new AppError("Friend room not found or has expired.", 404);
    }

    const now = Date.now();
    if (now >= room.expiresAtMs || room.status === "EXPIRED") {
      room.status = "EXPIRED";
      room.cancellationReason = "Room expired after 10 minutes.";
      await saveFriendRoom(room);
      await releaseRoomPlayers(room);
      throw new AppError("This friend room has expired.", 410);
    }

    if (room.status === "MATCH_STARTING") {
      throw new AppError("This friend room match has already started.", 409);
    }

    if (room.status === "CANCELLED") {
      throw new AppError("This friend room was cancelled by the host.", 410);
    }

    if (room.host.playerId === playerId) {
      throw new AppError("You cannot join your own friend room as a guest.", 400);
    }

    if (room.guest) {
      if (room.guest.playerId === playerId) {
        return room;
      }
      throw new AppError("This friend room is already full.", 409);
    }

    await assertPlayerFreeForFriendRoom(playerId);

    room.guest = {
      playerId,
      teamCode: team.code,
      connected: true,
      ready: false,
      disconnectedAtMs: null,
    };
    room.status = "CONNECTED";

    await saveFriendRoom(room);
    await redis.set(
      friendPlayerKey(playerId),
      roomCode,
      "EX",
      Math.max(30, Math.ceil((room.expiresAtMs - now) / 1000)),
    );
    return room;
  });
}

export async function connectToFriendLobby(
  rawCode: string,
  playerId: string,
): Promise<InternalFriendRoom> {
  const roomCode = normalizeRoomCode(rawCode);
  return withRoomLock(roomCode, async () => {
    const room = await getFriendRoom(roomCode);
    if (!room) {
      throw new AppError("Friend room not found or has expired.", 404);
    }
    const now = Date.now();
    if (now >= room.expiresAtMs && room.status !== "CANCELLED") {
      room.status = "EXPIRED";
      room.cancellationReason = "Room expired after 10 minutes.";
      await saveFriendRoom(room);
      await releaseRoomPlayers(room);
      return room;
    }
    if (room.host.playerId === playerId) {
      room.host.connected = true;
      room.host.disconnectedAtMs = null;
      await saveFriendRoom(room);
      return room;
    }
    if (room.guest?.playerId === playerId) {
      room.guest.connected = true;
      room.guest.disconnectedAtMs = null;
      await saveFriendRoom(room);
      return room;
    }
    throw new AppError("You are not a participant in this friend room.", 403);
  });
}

export async function setFriendReady(
  rawCode: string,
  playerId: string,
  ready: boolean,
): Promise<InternalFriendRoom> {
  const roomCode = normalizeRoomCode(rawCode);
  return withRoomLock(roomCode, async () => {
    const room = await getFriendRoom(roomCode);
    if (!room) {
      throw new AppError("Friend room not found or has expired.", 404);
    }
    if (room.status === "CANCELLED" || room.status === "EXPIRED") {
      throw new AppError("This room is no longer active.", 409);
    }
    if (!room.guest) {
      throw new AppError("Waiting for your friend to join before readying up.", 409);
    }

    if (room.host.playerId === playerId) {
      room.host.ready = ready;
    } else if (room.guest.playerId === playerId) {
      room.guest.ready = ready;
    } else {
      throw new AppError("You are not a participant in this friend room.", 403);
    }

    if (room.status === "MATCH_STARTING") {
      return room;
    }

    if (room.host.ready && room.guest.ready) {
      if (!room.matchId) {
        const matchId = await createFriendMatchReservation({
          category: room.category,
          difficultyMode: room.difficultyMode,
          host: {
            playerId: room.host.playerId,
            teamCode: room.host.teamCode,
          },
          guest: {
            playerId: room.guest.playerId,
            teamCode: room.guest.teamCode,
          },
        });
        room.matchId = matchId;
      }
      room.status = "MATCH_STARTING";
      await saveFriendRoom(room);
      await releaseRoomPlayers(room);
      return room;
    }

    room.status = "CONNECTED";
    await saveFriendRoom(room);
    return room;
  });
}

export async function leaveFriendRoom(
  rawCode: string,
  playerId: string,
): Promise<InternalFriendRoom | null> {
  const roomCode = normalizeRoomCode(rawCode);
  return withRoomLock(roomCode, async () => {
    const room = await getFriendRoom(roomCode);
    if (!room) return null;

    if (room.host.playerId === playerId) {
      if (room.status !== "CANCELLED" && room.status !== "EXPIRED") {
        room.status = "CANCELLED";
        room.cancellationReason = "Host cancelled the room.";
        await saveFriendRoom(room);
        await releaseRoomPlayers(room);
      }
      return room;
    }

    if (room.guest?.playerId === playerId) {
      await redis.del(friendPlayerKey(playerId));
      room.guest = null;
      room.host.ready = false;
      if (room.status !== "CANCELLED" && room.status !== "EXPIRED") {
        room.status = "WAITING_FOR_FRIEND";
      }
      await saveFriendRoom(room);
      return room;
    }

    return null;
  });
}

export async function cancelFriendRoom(
  rawCode: string,
  playerId: string,
): Promise<InternalFriendRoom> {
  const roomCode = normalizeRoomCode(rawCode);
  return withRoomLock(roomCode, async () => {
    const room = await getFriendRoom(roomCode);
    if (!room) {
      throw new AppError("Friend room not found or has expired.", 404);
    }
    if (room.host.playerId !== playerId) {
      throw new AppError("Only the room host can cancel the room.", 403);
    }
    if (room.status !== "CANCELLED" && room.status !== "EXPIRED") {
      room.status = "CANCELLED";
      room.cancellationReason = "Host cancelled the room.";
      await saveFriendRoom(room);
      await releaseRoomPlayers(room);
    }
    return room;
  });
}

export async function markPlayerDisconnectedInFriendRoom(
  playerId: string,
): Promise<InternalFriendRoom | null> {
  await ensureRedisConnected();
  const roomCode = await redis.get(friendPlayerKey(playerId));
  if (!roomCode) return null;

  return withRoomLock(roomCode, async () => {
    const room = await getFriendRoom(roomCode);
    if (!room || room.status === "CANCELLED" || room.status === "EXPIRED") {
      return null;
    }
    const now = Date.now();
    if (room.host.playerId === playerId) {
      room.host.connected = false;
      room.host.disconnectedAtMs = room.host.disconnectedAtMs ?? now;
      await saveFriendRoom(room);
      return room;
    }
    if (room.guest?.playerId === playerId) {
      room.guest.connected = false;
      room.guest.disconnectedAtMs = room.guest.disconnectedAtMs ?? now;
      await saveFriendRoom(room);
      return room;
    }
    return null;
  });
}

export async function markPlayerReconnectedInFriendRoom(
  playerId: string,
): Promise<InternalFriendRoom | null> {
  await ensureRedisConnected();
  const roomCode = await redis.get(friendPlayerKey(playerId));
  if (!roomCode) return null;

  return withRoomLock(roomCode, async () => {
    const room = await getFriendRoom(roomCode);
    if (!room || room.status === "CANCELLED" || room.status === "EXPIRED") {
      return null;
    }
    if (room.host.playerId === playerId && !room.host.connected) {
      room.host.connected = true;
      room.host.disconnectedAtMs = null;
      await saveFriendRoom(room);
      return room;
    }
    if (room.guest?.playerId === playerId && !room.guest.connected) {
      room.guest.connected = true;
      room.guest.disconnectedAtMs = null;
      await saveFriendRoom(room);
      return room;
    }
    return null;
  });
}

export async function tickFriendRooms(): Promise<InternalFriendRoom[]> {
  await ensureRedisConnected();
  const codes = await redis.smembers(FRIEND_ROOMS_SET_KEY);
  const changed: InternalFriendRoom[] = [];
  const now = Date.now();

  for (const roomCode of codes) {
    try {
      const updated = await withRoomLock(roomCode, async () => {
        const room = await getFriendRoom(roomCode);
        if (!room) {
          await redis.srem(FRIEND_ROOMS_SET_KEY, roomCode);
          return null;
        }
        if (room.status === "CANCELLED" || room.status === "EXPIRED") {
          await redis.srem(FRIEND_ROOMS_SET_KEY, roomCode);
          return null;
        }

        if (now >= room.expiresAtMs) {
          room.status = "EXPIRED";
          room.cancellationReason = "Room expired after 10 minutes.";
          await saveFriendRoom(room);
          await releaseRoomPlayers(room);
          return room;
        }

        if (
          room.host.disconnectedAtMs !== null &&
          now - room.host.disconnectedAtMs >= LOBBY_DISCONNECT_GRACE_MS
        ) {
          room.status = "CANCELLED";
          room.cancellationReason = "Host disconnected from the lobby.";
          await saveFriendRoom(room);
          await releaseRoomPlayers(room);
          return room;
        }

        if (
          room.guest &&
          room.guest.disconnectedAtMs !== null &&
          now - room.guest.disconnectedAtMs >= LOBBY_DISCONNECT_GRACE_MS
        ) {
          const guestId = room.guest.playerId;
          await redis.del(friendPlayerKey(guestId));
          room.guest = null;
          room.host.ready = false;
          room.status = "WAITING_FOR_FRIEND";
          await saveFriendRoom(room);
          return room;
        }

        return null;
      });
      if (updated) changed.push(updated);
    } catch {
      await redis.srem(FRIEND_ROOMS_SET_KEY, roomCode);
    }
  }

  return changed;
}

export function toPublicFriendRoomState(
  room: InternalFriendRoom,
  viewerPlayerId: string,
  now = Date.now(),
): FriendRoomPublicState {
  const viewerRole: FriendRoomPublicState["viewerRole"] =
    room.host.playerId === viewerPlayerId
      ? "host"
      : room.guest?.playerId === viewerPlayerId
        ? "guest"
        : "preview";

  return {
    roomCode: room.roomCode,
    status: room.status,
    category: room.category,
    difficultyMode: room.difficultyMode,
    rankedEligible: false,
    expiresAtMs: room.expiresAtMs,
    serverNowMs: now,
    viewerRole,
    host: {
      teamCode: room.host.teamCode,
      connected: room.host.connected,
      ready: room.host.ready,
    },
    guest: room.guest
      ? {
          teamCode: room.guest.teamCode,
          connected: room.guest.connected,
          ready: room.guest.ready,
        }
      : null,
    matchId: room.matchId ?? null,
    cancellationReason: room.cancellationReason,
  };
}
