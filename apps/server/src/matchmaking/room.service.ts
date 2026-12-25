import { randomInt } from "crypto";
import type {
  BatBowlChoice,
  CoinSide,
  MultiplayerMatchPhase,
  MultiplayerMatchStatePayload,
} from "@fanxi/shared";
import { ensureRedisConnected, redis } from "../config/redis";

const ROOM_TTL_SECONDS = 600;
const INTRO_DURATION_MS = 3000;
const TOSS_CALL_DURATION_MS = 5000;
const COIN_SPIN_DURATION_MS = 1500;
const BAT_BOWL_DECISION_DURATION_MS = 10000;
const DISCONNECT_GRACE_MS = 5000;

const ROOMS_SET_KEY = "fanxi:mm:rooms";
const ACTIVE_MATCHES_SET_KEY = "fanxi:active_matches";

function roomKey(matchId: string): string {
  return `fanxi:mm:room:${matchId}`;
}

function activeMatchPlayerKey(playerId: string): string {
  return `fanxi:active_match:${playerId}`;
}

function matchRecordKey(matchId: string): string {
  return `fanxi:mm:match:${matchId}`;
}

export interface RoomPlayer {
  playerId: string;
  teamCode: string;
  rating: number;
  ready: boolean;
  disconnectedAtMs: number | null;
}

export interface MultiplayerRoomRecord {
  matchId: string;
  phase: MultiplayerMatchPhase;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  createdAtMs: number;
  phaseDeadlineAtMs: number | null;
  playerA: RoomPlayer;
  playerB: RoomPlayer;
  toss: {
    callerRole: "A" | "B";
    calledSide: CoinSide | null;
    coinResult: CoinSide | null;
    winnerRole: "A" | "B" | null;
    animationStartAtMs: number | null;
    decisionDeadlineAtMs: number | null;
    decision: BatBowlChoice | null;
  } | null;
  innings: {
    number: 1;
    battingRole: "A" | "B";
    bowlingRole: "A" | "B";
    runs: number;
    wickets: number;
    ballsRemaining: number;
    wicketsRemaining: number;
  } | null;
  cancellationReason: string | null;
}

// Per-match in-process lock to serialize transitions & prevent duplicate tosses
const matchLocks = new Map<string, Promise<unknown>>();

async function withMatchLock<T>(matchId: string, fn: () => Promise<T>): Promise<T> {
  const prev = matchLocks.get(matchId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  matchLocks.set(matchId, next);
  try {
    return await next;
  } finally {
    if (matchLocks.get(matchId) === next) {
      matchLocks.delete(matchId);
    }
  }
}

async function getRoom(matchId: string): Promise<MultiplayerRoomRecord | null> {
  await ensureRedisConnected();
  const raw = await redis.get(roomKey(matchId));
  if (!raw) return null;
  return JSON.parse(raw) as MultiplayerRoomRecord;
}

async function saveRoom(room: MultiplayerRoomRecord): Promise<void> {
  await redis
    .multi()
    .set(roomKey(room.matchId), JSON.stringify(room), "EX", ROOM_TTL_SECONDS)
    .sadd(ROOMS_SET_KEY, room.matchId)
    .exec();
}

async function releaseRoomReservations(room: MultiplayerRoomRecord): Promise<void> {
  await redis
    .multi()
    .del(activeMatchPlayerKey(room.playerA.playerId))
    .del(activeMatchPlayerKey(room.playerB.playerId))
    .del(matchRecordKey(room.matchId))
    .srem(ACTIVE_MATCHES_SET_KEY, room.matchId)
    .srem(ROOMS_SET_KEY, room.matchId)
    .exec();
}

function getPlayerRole(room: MultiplayerRoomRecord, playerId: string): "A" | "B" | null {
  if (room.playerA.playerId === playerId) return "A";
  if (room.playerB.playerId === playerId) return "B";
  return null;
}

function resolveCoinFlip(
  room: MultiplayerRoomRecord,
  calledSide: CoinSide,
  now: number,
): void {
  if (!room.toss || room.toss.coinResult !== null) return;
  const coinResult: CoinSide = randomInt(2) === 0 ? "heads" : "tails";
  const callerRole = room.toss.callerRole;
  const otherRole: "A" | "B" = callerRole === "A" ? "B" : "A";
  const winnerRole = coinResult === calledSide ? callerRole : otherRole;

  room.toss.calledSide = calledSide;
  room.toss.coinResult = coinResult;
  room.toss.winnerRole = winnerRole;
  room.toss.animationStartAtMs = now;
  room.toss.decisionDeadlineAtMs =
    now + COIN_SPIN_DURATION_MS + BAT_BOWL_DECISION_DURATION_MS;
  room.phase = "COIN_SPIN";
  room.phaseDeadlineAtMs = now + COIN_SPIN_DURATION_MS;
}

function finalizeTossDecision(
  room: MultiplayerRoomRecord,
  choice: BatBowlChoice,
): void {
  if (!room.toss || !room.toss.winnerRole || room.toss.decision !== null) return;
  const winnerRole = room.toss.winnerRole;
  const otherRole: "A" | "B" = winnerRole === "A" ? "B" : "A";
  const battingRole = choice === "bat" ? winnerRole : otherRole;
  const bowlingRole = battingRole === "A" ? "B" : "A";

  room.toss.decision = choice;
  room.phase = "FIRST_INNINGS_READY";
  room.phaseDeadlineAtMs = null;
  room.innings = {
    number: 1,
    battingRole,
    bowlingRole,
    runs: 0,
    wickets: 0,
    ballsRemaining: 6,
    wicketsRemaining: 2,
  };
}

export async function createRoomForMatchedPair(params: {
  matchId: string;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  playerA: { playerId: string; teamCode: string; rating: number };
  playerB: { playerId: string; teamCode: string; rating: number };
}): Promise<MultiplayerRoomRecord> {
  return withMatchLock(params.matchId, async () => {
    await ensureRedisConnected();
    const existing = await getRoom(params.matchId);
    if (existing) return existing;

    const room: MultiplayerRoomRecord = {
      matchId: params.matchId,
      phase: "WAITING_FOR_PLAYERS",
      category: params.category,
      difficultyMode: params.difficultyMode,
      createdAtMs: Date.now(),
      phaseDeadlineAtMs: null,
      playerA: {
        ...params.playerA,
        ready: false,
        disconnectedAtMs: null,
      },
      playerB: {
        ...params.playerB,
        ready: false,
        disconnectedAtMs: null,
      },
      toss: null,
      innings: null,
      cancellationReason: null,
    };

    await saveRoom(room);
    return room;
  });
}

export async function joinAndReadyMatchRoom(
  matchId: string,
  playerId: string,
  markReady: boolean,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) {
      throw new Error("Match room not found or has expired.");
    }

    const role = getPlayerRole(room, playerId);
    if (!role) {
      throw new Error("You are not a participant in this match.");
    }

    const target = role === "A" ? room.playerA : room.playerB;
    target.disconnectedAtMs = null;
    if (markReady) {
      target.ready = true;
    }

    const now = Date.now();
    if (
      room.phase === "WAITING_FOR_PLAYERS" &&
      room.playerA.ready &&
      room.playerB.ready
    ) {
      room.phase = "MATCH_INTRO";
      room.phaseDeadlineAtMs = now + INTRO_DURATION_MS;
    }

    await saveRoom(room);
    return room;
  });
}

export async function submitTossCall(
  matchId: string,
  playerId: string,
  side: CoinSide,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) throw new Error("Match room not found.");

    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    if (room.phase !== "TOSS_CALL" || !room.toss) {
      throw new Error("Toss call is not active.");
    }
    if (room.toss.callerRole !== role) {
      throw new Error("Only the selected toss caller can call the coin.");
    }
    if (room.toss.calledSide !== null || room.toss.coinResult !== null) {
      throw new Error("Coin side has already been called.");
    }

    resolveCoinFlip(room, side, Date.now());
    await saveRoom(room);
    return room;
  });
}

export async function submitTossDecision(
  matchId: string,
  playerId: string,
  choice: BatBowlChoice,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) throw new Error("Match room not found.");

    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    if (room.phase !== "BAT_BOWL_DECISION" || !room.toss) {
      throw new Error("Bat or bowl decision is not active.");
    }
    if (room.toss.winnerRole !== role) {
      throw new Error("Only the toss winner can choose to bat or bowl.");
    }
    if (room.toss.decision !== null) {
      throw new Error("Toss decision has already been submitted.");
    }

    finalizeTossDecision(room, choice);
    await saveRoom(room);
    return room;
  });
}

export async function cancelMatchRoom(
  matchId: string,
  playerId: string,
  reason: string,
): Promise<MultiplayerRoomRecord | null> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) return null;

    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    if (room.phase === "CANCELLED") return room;

    room.phase = "CANCELLED";
    room.phaseDeadlineAtMs = null;
    room.cancellationReason = reason;
    await saveRoom(room);
    await releaseRoomReservations(room);
    return room;
  });
}

export async function markPlayerDisconnectedInMatch(playerId: string): Promise<void> {
  await ensureRedisConnected();
  const matchId = await redis.get(activeMatchPlayerKey(playerId));
  if (!matchId) return;

  await withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) return;
    if (room.phase === "CANCELLED" || room.phase === "FIRST_INNINGS_READY") return;
    const role = getPlayerRole(room, playerId);
    if (!role) return;
    const target = role === "A" ? room.playerA : room.playerB;
    if (target.disconnectedAtMs === null) {
      target.disconnectedAtMs = Date.now();
      await saveRoom(room);
    }
  });
}

export async function markPlayerReconnectedInMatch(playerId: string): Promise<void> {
  await ensureRedisConnected();
  const matchId = await redis.get(activeMatchPlayerKey(playerId));
  if (!matchId) return;

  await withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) return;
    const role = getPlayerRole(room, playerId);
    if (!role) return;
    const target = role === "A" ? room.playerA : room.playerB;
    if (target.disconnectedAtMs !== null) {
      target.disconnectedAtMs = null;
      await saveRoom(room);
    }
  });
}

export async function tickActiveMatchRooms(): Promise<MultiplayerRoomRecord[]> {
  await ensureRedisConnected();
  const matchIds = await redis.smembers(ROOMS_SET_KEY);
  const changedRooms: MultiplayerRoomRecord[] = [];
  const now = Date.now();

  for (const matchId of matchIds) {
    const updated = await withMatchLock(matchId, async () => {
      const room = await getRoom(matchId);
      if (!room) {
        await redis.srem(ROOMS_SET_KEY, matchId);
        return null;
      }

      if (room.phase === "CANCELLED" || room.phase === "FIRST_INNINGS_READY") {
        if (room.phase === "CANCELLED") {
          await redis.srem(ROOMS_SET_KEY, matchId);
        }
        return null;
      }

      const aTimedOut =
        room.playerA.disconnectedAtMs !== null &&
        now - room.playerA.disconnectedAtMs >= DISCONNECT_GRACE_MS;
      const bTimedOut =
        room.playerB.disconnectedAtMs !== null &&
        now - room.playerB.disconnectedAtMs >= DISCONNECT_GRACE_MS;

      if (aTimedOut || bTimedOut) {
        room.phase = "CANCELLED";
        room.phaseDeadlineAtMs = null;
        room.cancellationReason = "Opponent disconnected before match start.";
        await saveRoom(room);
        await releaseRoomReservations(room);
        return room;
      }

      if (room.phase === "MATCH_INTRO" && room.phaseDeadlineAtMs && now >= room.phaseDeadlineAtMs) {
        const callerRole: "A" | "B" = randomInt(2) === 0 ? "A" : "B";
        room.phase = "TOSS_CALL";
        room.phaseDeadlineAtMs = now + TOSS_CALL_DURATION_MS;
        room.toss = {
          callerRole,
          calledSide: null,
          coinResult: null,
          winnerRole: null,
          animationStartAtMs: null,
          decisionDeadlineAtMs: null,
          decision: null,
        };
        await saveRoom(room);
        return room;
      }

      if (room.phase === "TOSS_CALL" && room.phaseDeadlineAtMs && now >= room.phaseDeadlineAtMs) {
        resolveCoinFlip(room, "heads", now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "COIN_SPIN" && room.phaseDeadlineAtMs && now >= room.phaseDeadlineAtMs) {
        room.phase = "BAT_BOWL_DECISION";
        room.phaseDeadlineAtMs = room.toss?.decisionDeadlineAtMs ?? now + BAT_BOWL_DECISION_DURATION_MS;
        await saveRoom(room);
        return room;
      }

      if (
        room.phase === "BAT_BOWL_DECISION" &&
        room.phaseDeadlineAtMs &&
        now >= room.phaseDeadlineAtMs
      ) {
        finalizeTossDecision(room, "bat");
        await saveRoom(room);
        return room;
      }

      return null;
    });

    if (updated) {
      changedRooms.push(updated);
    }
  }

  return changedRooms;
}

export function toPublicMatchState(
  room: MultiplayerRoomRecord,
  viewerPlayerId: string,
  now = Date.now(),
): MultiplayerMatchStatePayload {
  const viewerIsA = room.playerA.playerId === viewerPlayerId;
  const viewerRole: "A" | "B" = viewerIsA ? "A" : "B";
  const you = viewerIsA ? room.playerA : room.playerB;
  const opponent = viewerIsA ? room.playerB : room.playerA;

  const callerTeamCode =
    room.toss?.callerRole === "A" ? room.playerA.teamCode : room.playerB.teamCode;
  const winnerTeamCode =
    room.toss?.winnerRole === "A"
      ? room.playerA.teamCode
      : room.toss?.winnerRole === "B"
        ? room.playerB.teamCode
        : null;

  const battingTeamCode =
    room.innings?.battingRole === "A" ? room.playerA.teamCode : room.playerB.teamCode;
  const bowlingTeamCode =
    room.innings?.bowlingRole === "A" ? room.playerA.teamCode : room.playerB.teamCode;

  return {
    matchId: room.matchId,
    phase: room.phase,
    category: room.category,
    difficultyMode: room.difficultyMode,
    serverNowMs: now,
    phaseDeadlineAtMs: room.phaseDeadlineAtMs,
    you: {
      teamCode: you.teamCode,
      rating: you.rating,
      ready: you.ready,
    },
    opponent: {
      teamCode: opponent.teamCode,
      rating: opponent.rating,
      ready: opponent.ready,
    },
    toss: room.toss
      ? {
          youAreCaller: room.toss.callerRole === viewerRole,
          callerTeamCode,
          calledSide: room.toss.calledSide,
          coinResult: room.toss.coinResult,
          youWonToss:
            room.toss.winnerRole === null ? null : room.toss.winnerRole === viewerRole,
          winnerTeamCode,
          animationStartAtMs: room.toss.animationStartAtMs,
          decisionDeadlineAtMs: room.toss.decisionDeadlineAtMs,
          decision: room.toss.decision,
        }
      : null,
    innings: room.innings
      ? {
          number: 1,
          battingTeamCode,
          bowlingTeamCode,
          localRole: room.innings.battingRole === viewerRole ? "batting" : "bowling",
          runs: room.innings.runs,
          wickets: room.innings.wickets,
          ballsRemaining: room.innings.ballsRemaining,
          wicketsRemaining: room.innings.wicketsRemaining,
        }
      : null,
    cancellationReason: room.cancellationReason,
  };
}
