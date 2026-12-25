import type { PresenceSnapshot } from "@fanxi/shared";
import { ensureRedisConnected, redis } from "../config/redis";

const PRESENCE_TTL_SECONDS = 35;
const ONLINE_SET_KEY = "fanxi:presence:online";
const SEARCHING_SET_KEY = "fanxi:mm:searching";
const ACTIVE_MATCHES_SET_KEY = "fanxi:active_matches";

function playerKey(playerId: string): string {
  return `fanxi:presence:player:${playerId}`;
}

function socketsKey(playerId: string): string {
  return `fanxi:presence:sockets:${playerId}`;
}

export async function registerPlayerSocket(
  playerId: string,
  socketId: string,
  teamCode: string | null,
): Promise<PresenceSnapshot> {
  await ensureRedisConnected();
  const now = String(Date.now());

  await redis
    .multi()
    .sadd(socketsKey(playerId), socketId)
    .expire(socketsKey(playerId), PRESENCE_TTL_SECONDS)
    .hset(playerKey(playerId), {
      teamCode: teamCode ?? "",
      lastSeenMs: now,
    })
    .expire(playerKey(playerId), PRESENCE_TTL_SECONDS)
    .sadd(ONLINE_SET_KEY, playerId)
    .exec();

  return getPresenceSnapshot();
}

export async function heartbeatPlayerSocket(
  playerId: string,
  socketId: string,
  teamCode: string | null,
): Promise<PresenceSnapshot> {
  await ensureRedisConnected();
  const now = String(Date.now());

  await redis
    .multi()
    .sadd(socketsKey(playerId), socketId)
    .expire(socketsKey(playerId), PRESENCE_TTL_SECONDS)
    .hset(playerKey(playerId), {
      teamCode: teamCode ?? "",
      lastSeenMs: now,
    })
    .expire(playerKey(playerId), PRESENCE_TTL_SECONDS)
    .sadd(ONLINE_SET_KEY, playerId)
    .exec();

  return getPresenceSnapshot();
}

export async function updatePresenceTeam(
  playerId: string,
  teamCode: string | null,
): Promise<PresenceSnapshot> {
  await ensureRedisConnected();
  const exists = await redis.exists(playerKey(playerId));
  if (exists) {
    await redis.hset(playerKey(playerId), "teamCode", teamCode ?? "");
  }
  return getPresenceSnapshot();
}

export async function unregisterPlayerSocket(
  playerId: string,
  socketId: string,
): Promise<{ snapshot: PresenceSnapshot; fullyDisconnected: boolean }> {
  await ensureRedisConnected();
  await redis.srem(socketsKey(playerId), socketId);
  const remaining = await redis.scard(socketsKey(playerId));

  if (remaining === 0) {
    await redis
      .multi()
      .del(socketsKey(playerId))
      .del(playerKey(playerId))
      .srem(ONLINE_SET_KEY, playerId)
      .exec();
    return {
      snapshot: await getPresenceSnapshot(),
      fullyDisconnected: true,
    };
  }

  return {
    snapshot: await getPresenceSnapshot(),
    fullyDisconnected: false,
  };
}

export async function isPlayerOnline(playerId: string): Promise<boolean> {
  await ensureRedisConnected();
  const [inSet, hasKey] = await Promise.all([
    redis.sismember(ONLINE_SET_KEY, playerId),
    redis.exists(playerKey(playerId)),
  ]);
  return inSet === 1 && hasKey === 1;
}

export async function getPresenceSnapshot(): Promise<PresenceSnapshot> {
  await ensureRedisConnected();
  const playerIds = await redis.smembers(ONLINE_SET_KEY);
  const byTeam: Record<string, number> = {};
  const staleIds: string[] = [];
  let onlineCount = 0;

  if (playerIds.length > 0) {
    const pipeline = redis.pipeline();
    for (const id of playerIds) {
      pipeline.hget(playerKey(id), "teamCode");
    }
    const results = await pipeline.exec();

    playerIds.forEach((id, idx) => {
      const [err, val] = results?.[idx] ?? [null, null];
      if (err || val === null) {
        staleIds.push(id);
      } else {
        onlineCount += 1;
        const code = typeof val === "string" ? val : "";
        if (code) {
          byTeam[code] = (byTeam[code] ?? 0) + 1;
        }
      }
    });

    if (staleIds.length > 0) {
      await redis.srem(ONLINE_SET_KEY, ...staleIds);
    }
  }

  const [searchingPlayers, activeMatches] = await Promise.all([
    redis.scard(SEARCHING_SET_KEY),
    redis.scard(ACTIVE_MATCHES_SET_KEY),
  ]);

  return {
    onlinePlayers: onlineCount,
    searchingPlayers,
    activeMatches,
    byTeam,
  };
}
