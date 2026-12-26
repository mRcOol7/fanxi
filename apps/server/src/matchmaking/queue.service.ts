import { randomUUID } from "crypto";
import type {
  JoinQueuePayload,
  MatchFoundPayload,
  QueueJoinedPayload,
  QueueStatusPayload,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { ensureRedisConnected, redis } from "../config/redis";
import { getPracticeCategoryAvailability } from "../services/practice.service";
import { isPlayerOnline } from "../services/presence.service";
import { hasActiveFriendRoom } from "./friend-room.service";
import { createRoomForMatchedPair } from "./room.service";
import { getPlayerCategoryRatingValue } from "../rankings/rating.service";

const ENTRY_TTL_SECONDS = 180;
const MATCH_TTL_SECONDS = 300;
const SEARCHING_SET_KEY = "fanxi:mm:searching";
const QUEUE_REGISTRY_KEY = "fanxi:mm:queues";
const ACTIVE_MATCHES_SET_KEY = "fanxi:active_matches";

export interface QueueEntry {
  playerId: string;
  teamCode: string;
  rating: number;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  joinedAtMs: number;
}

export interface MatchedPair {
  matchId: string;
  playerA: QueueEntry;
  playerB: QueueEntry;
  payloadA: MatchFoundPayload;
  payloadB: MatchFoundPayload;
}

function queueZsetKey(category: string, difficultyMode: string): string {
  return `fanxi:mm:queue:${category}:${difficultyMode}`;
}

function entryKey(playerId: string): string {
  return `fanxi:mm:entry:${playerId}`;
}

function activeMatchPlayerKey(playerId: string): string {
  return `fanxi:active_match:${playerId}`;
}

function matchRecordKey(matchId: string): string {
  return `fanxi:mm:match:${matchId}`;
}

/**
 * Atomic Lua script:
 * Verifies both entries still exist in queue and neither player has an active match,
 * then removes both from queue/searching and reserves both with matchId.
 */
const RESERVE_PAIR_LUA = `
local entryA = KEYS[1]
local entryB = KEYS[2]
local activeA = KEYS[3]
local activeB = KEYS[4]
local zsetKey = KEYS[5]
local searchingSet = KEYS[6]
local activeMatchesSet = KEYS[7]
local matchRecKey = KEYS[8]

local idA = ARGV[1]
local idB = ARGV[2]
local matchId = ARGV[3]
local ttl = tonumber(ARGV[4])
local matchJson = ARGV[5]

if redis.call('EXISTS', entryA) == 0 or redis.call('EXISTS', entryB) == 0 then
  return 0
end
if redis.call('EXISTS', activeA) == 1 or redis.call('EXISTS', activeB) == 1 then
  return 0
end

redis.call('ZREM', zsetKey, idA, idB)
redis.call('SREM', searchingSet, idA, idB)
redis.call('DEL', entryA, entryB)
redis.call('SET', activeA, matchId, 'EX', ttl)
redis.call('SET', activeB, matchId, 'EX', ttl)
redis.call('SET', matchRecKey, matchJson, 'EX', ttl)
redis.call('SADD', activeMatchesSet, matchId)
return 1
`;

export function getRatingWindow(elapsedMs: number): {
  maxDiff: number;
  label: string;
} {
  if (elapsedMs < 5000) return { maxDiff: 200, label: "±200" };
  if (elapsedMs < 10000) return { maxDiff: 400, label: "±400" };
  return { maxDiff: Number.POSITIVE_INFINITY, label: "Any rating" };
}

const SUPPORTED_CATEGORIES = [
  "Mixed",
  "General Knowledge",
  "Indian GK",
  "Mathematics",
  "Science",
  "Geography",
  "History",
  "Technology",
  "Reasoning",
  "Entertainment",
  "Sports",
  "Cricket",
  "IPL",
] as const;

function normalizeCategory(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  const match = SUPPORTED_CATEGORIES.find((c) => c.toLowerCase() === trimmed);
  return match ?? null;
}

export async function joinMatchmakingQueue(
  playerId: string,
  payload: JoinQueuePayload,
): Promise<QueueJoinedPayload> {
  await ensureRedisConnected();

  const normalizedCategory = normalizeCategory(payload.category);
  if (!normalizedCategory) {
    throw new Error(`Unsupported matchmaking category: ${payload.category}`);
  }

  const [
    player,
    availabilityList,
    existingMatch,
    existingEntry,
    inFriendRoom,
    categoryRating,
  ] = await Promise.all([
    prisma.anonymousPlayer.findUnique({
      where: { id: playerId },
      include: { selectedTeam: true },
    }),
    getPracticeCategoryAvailability(),
    redis.get(activeMatchPlayerKey(playerId)),
    redis.get(entryKey(playerId)),
    hasActiveFriendRoom(playerId),
    getPlayerCategoryRatingValue(playerId, normalizedCategory),
  ]);

  if (!player?.selectedTeam) {
    throw new Error("Please select an IPL team before joining matchmaking.");
  }

  const catAvail = availabilityList.find(
    (a) => a.category.toLowerCase() === normalizedCategory.toLowerCase(),
  );
  const isReady = catAvail
    ? payload.difficultyMode === "Advanced"
      ? catAvail.advancedReady
      : catAvail.standardReady
    : false;
  if (!isReady) {
    throw new Error(
      `Insufficient approved ${payload.difficultyMode} questions for ${normalizedCategory}.`,
    );
  }

  if (existingMatch) {
    const matchExists = await redis.exists(matchRecordKey(existingMatch));
    if (matchExists) {
      throw new Error("You already have an active match reservation.");
    }
    await redis.del(activeMatchPlayerKey(playerId));
  }

  if (existingEntry) {
    throw new Error("You are already searching in matchmaking.");
  }

  if (inFriendRoom) {
    throw new Error("Leave your private friend room before joining public matchmaking.");
  }

  const joinedAtMs = Date.now();
  const entry: QueueEntry = {
    playerId,
    teamCode: player.selectedTeam.code,
    rating: categoryRating,
    category: normalizedCategory,
    difficultyMode: payload.difficultyMode,
    joinedAtMs,
  };

  const zKey = queueZsetKey(normalizedCategory, payload.difficultyMode);

  await redis
    .multi()
    .set(entryKey(playerId), JSON.stringify(entry), "EX", ENTRY_TTL_SECONDS)
    .zadd(zKey, joinedAtMs, playerId)
    .sadd(SEARCHING_SET_KEY, playerId)
    .sadd(QUEUE_REGISTRY_KEY, zKey)
    .exec();

  return {
    category: normalizedCategory,
    difficultyMode: payload.difficultyMode,
    teamCode: entry.teamCode,
    rating: entry.rating,
    joinedAtMs,
  };
}

export async function leaveMatchmakingQueue(playerId: string): Promise<boolean> {
  await ensureRedisConnected();
  const raw = await redis.get(entryKey(playerId));
  await redis.srem(SEARCHING_SET_KEY, playerId);

  if (!raw) {
    const queues = await redis.smembers(QUEUE_REGISTRY_KEY);
    if (queues.length > 0) {
      const pipe = redis.pipeline();
      for (const q of queues) pipe.zrem(q, playerId);
      await pipe.exec();
    }
    return false;
  }

  const entry = JSON.parse(raw) as QueueEntry;
  const zKey = queueZsetKey(entry.category, entry.difficultyMode);
  await redis
    .multi()
    .del(entryKey(playerId))
    .zrem(zKey, playerId)
    .srem(SEARCHING_SET_KEY, playerId)
    .exec();

  return true;
}

export async function getQueueStatusForPlayer(
  playerId: string,
): Promise<QueueStatusPayload | null> {
  await ensureRedisConnected();
  const raw = await redis.get(entryKey(playerId));
  if (!raw) return null;
  const entry = JSON.parse(raw) as QueueEntry;
  const elapsedMs = Math.max(0, Date.now() - entry.joinedAtMs);
  const { label } = getRatingWindow(elapsedMs);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  return {
    elapsedSeconds,
    ratingWindowLabel: label,
    showFallbackOptions: elapsedSeconds >= 20,
  };
}

export async function listSearchingPlayerIds(): Promise<string[]> {
  await ensureRedisConnected();
  return redis.smembers(SEARCHING_SET_KEY);
}

export async function runMatchmakingCycle(): Promise<MatchedPair[]> {
  await ensureRedisConnected();
  const queues = await redis.smembers(QUEUE_REGISTRY_KEY);
  const matchedPairs: MatchedPair[] = [];
  const now = Date.now();

  for (const zKey of queues) {
    const orderedIds = await redis.zrange(zKey, 0, -1);
    if (orderedIds.length < 2) continue;

    const entries: QueueEntry[] = [];
    for (const id of orderedIds) {
      const online = await isPlayerOnline(id);
      const raw = await redis.get(entryKey(id));
      if (!online || !raw) {
        await redis
          .multi()
          .zrem(zKey, id)
          .srem(SEARCHING_SET_KEY, id)
          .del(entryKey(id))
          .exec();
        continue;
      }
      entries.push(JSON.parse(raw) as QueueEntry);
    }

    const usedInCycle = new Set<string>();

    for (let i = 0; i < entries.length; i += 1) {
      const a = entries[i]!;
      if (usedInCycle.has(a.playerId)) continue;

      const winA = getRatingWindow(now - a.joinedAtMs).maxDiff;

      for (let j = i + 1; j < entries.length; j += 1) {
        const b = entries[j]!;
        if (usedInCycle.has(b.playerId)) continue;
        if (a.playerId === b.playerId) continue;
        if (a.teamCode === b.teamCode) continue;
        if (a.category !== b.category || a.difficultyMode !== b.difficultyMode) continue;

        const winB = getRatingWindow(now - b.joinedAtMs).maxDiff;
        const allowedDiff = Math.max(winA, winB);
        if (Math.abs(a.rating - b.rating) > allowedDiff) continue;

        const matchId = `match_${randomUUID()}`;
        const matchRecord = JSON.stringify({
          matchId,
          playerAId: a.playerId,
          playerBId: b.playerId,
          category: a.category,
          difficultyMode: a.difficultyMode,
        });

        const reserved = await redis.eval(
          RESERVE_PAIR_LUA,
          8,
          entryKey(a.playerId),
          entryKey(b.playerId),
          activeMatchPlayerKey(a.playerId),
          activeMatchPlayerKey(b.playerId),
          zKey,
          SEARCHING_SET_KEY,
          ACTIVE_MATCHES_SET_KEY,
          matchRecordKey(matchId),
          a.playerId,
          b.playerId,
          matchId,
          String(MATCH_TTL_SECONDS),
          matchRecord,
        );

        if (reserved === 1) {
          usedInCycle.add(a.playerId);
          usedInCycle.add(b.playerId);

          await createRoomForMatchedPair({
            matchId,
            category: a.category,
            difficultyMode: a.difficultyMode,
            playerA: {
              playerId: a.playerId,
              teamCode: a.teamCode,
              rating: a.rating,
            },
            playerB: {
              playerId: b.playerId,
              teamCode: b.teamCode,
              rating: b.rating,
            },
          });

          matchedPairs.push({
            matchId,
            playerA: a,
            playerB: b,
            payloadA: {
              matchId,
              category: a.category,
              difficultyMode: a.difficultyMode,
              you: { teamCode: a.teamCode, rating: a.rating },
              opponent: { teamCode: b.teamCode, rating: b.rating },
            },
            payloadB: {
              matchId,
              category: b.category,
              difficultyMode: b.difficultyMode,
              you: { teamCode: b.teamCode, rating: b.rating },
              opponent: { teamCode: a.teamCode, rating: a.rating },
            },
          });
          break;
        }
      }
    }
  }

  return matchedPairs;
}

export async function releaseMatchReservation(
  requesterPlayerId: string,
  matchId: string,
): Promise<{ playerAId: string; playerBId: string } | null> {
  await ensureRedisConnected();
  const raw = await redis.get(matchRecordKey(matchId));
  if (!raw) {
    await redis.del(activeMatchPlayerKey(requesterPlayerId));
    await redis.srem(ACTIVE_MATCHES_SET_KEY, matchId);
    return null;
  }

  const rec = JSON.parse(raw) as {
    playerAId: string;
    playerBId: string;
  };
  if (rec.playerAId !== requesterPlayerId && rec.playerBId !== requesterPlayerId) {
    throw new Error("Not authorized to release this match reservation.");
  }

  await redis
    .multi()
    .del(activeMatchPlayerKey(rec.playerAId))
    .del(activeMatchPlayerKey(rec.playerBId))
    .del(matchRecordKey(matchId))
    .srem(ACTIVE_MATCHES_SET_KEY, matchId)
    .exec();

  return rec;
}
