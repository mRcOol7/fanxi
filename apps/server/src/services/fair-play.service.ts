import { prisma } from "../config/database";
import { ensureRedisConnected, redis } from "../config/redis";

export const FAIR_PLAY_THRESHOLDS = {
  INVALID_SUBMISSION_WINDOW_SEC: 300,
  INVALID_SUBMISSION_FLAG_COUNT: 5,
  FAST_CORRECT_MAX_MS: 1200,
  FAST_CORRECT_STREAK_FLAG: 4,
  REPEATED_PAIRING_HOURS: 24,
  REPEATED_PAIRING_FLAG: 4,
  REPEATED_FORFEIT_HOURS: 24,
  REPEATED_FORFEIT_FLAG: 3,
} as const;

export type FairPlayEventType =
  | "invalid_submission"
  | "event_burst"
  | "fast_correct_streak"
  | "repeated_pairing"
  | "repeated_forfeit";

export async function recordFairPlayEvent(params: {
  playerId: string;
  matchId?: string | null;
  eventType: FairPlayEventType;
  severity?: "info" | "flag";
  metadata?: Record<string, string | number | boolean>;
}): Promise<void> {
  try {
    await prisma.fairPlayEvent.create({
      data: {
        playerId: params.playerId,
        matchId: params.matchId ?? null,
        eventType: params.eventType,
        severity: params.severity ?? "info",
        metadata: params.metadata ?? undefined,
      },
    });
  } catch {
    // Monitoring must never interrupt gameplay
  }
}

export async function recordInvalidSubmission(
  playerId: string,
  matchId: string | null,
  reason: string,
): Promise<void> {
  try {
    await ensureRedisConnected();
    const key = `fanxi:fp:invalid:${playerId}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, FAIR_PLAY_THRESHOLDS.INVALID_SUBMISSION_WINDOW_SEC);
    }
    const severity =
      count >= FAIR_PLAY_THRESHOLDS.INVALID_SUBMISSION_FLAG_COUNT
        ? "flag"
        : "info";
    await recordFairPlayEvent({
      playerId,
      matchId,
      eventType: "invalid_submission",
      severity,
      metadata: { count, reason: reason.slice(0, 80) },
    });
  } catch {
    // Non-fatal
  }
}

export async function recordEventBurst(
  playerId: string,
  bucket: string,
): Promise<void> {
  await recordFairPlayEvent({
    playerId,
    eventType: "event_burst",
    severity: "flag",
    metadata: { bucket },
  });
}

export async function recordFastCorrectCheck(params: {
  playerId: string;
  matchId: string;
  responseTimeMs: number;
  isCorrect: boolean;
}): Promise<void> {
  try {
    await ensureRedisConnected();
    const key = `fanxi:fp:fast:${params.playerId}`;
    if (
      params.isCorrect &&
      params.responseTimeMs > 0 &&
      params.responseTimeMs <= FAIR_PLAY_THRESHOLDS.FAST_CORRECT_MAX_MS
    ) {
      const streak = await redis.incr(key);
      if (streak === 1) await redis.expire(key, 1800);
      if (streak >= FAIR_PLAY_THRESHOLDS.FAST_CORRECT_STREAK_FLAG) {
        await recordFairPlayEvent({
          playerId: params.playerId,
          matchId: params.matchId,
          eventType: "fast_correct_streak",
          severity: "flag",
          metadata: { streak, lastResponseTimeMs: params.responseTimeMs },
        });
      }
    } else {
      await redis.del(key);
    }
  } catch {
    // Non-fatal
  }
}

export async function recordRankedPairingCheck(
  playerAId: string,
  playerBId: string,
  matchId: string,
): Promise<void> {
  try {
    const since = new Date(
      Date.now() - FAIR_PLAY_THRESHOLDS.REPEATED_PAIRING_HOURS * 3600 * 1000,
    );
    const count = await prisma.multiplayerMatch.count({
      where: {
        matchType: "random",
        completedAt: { gte: since },
        OR: [
          { playerAId, playerBId },
          { playerAId: playerBId, playerBId: playerAId },
        ],
      },
    });
    if (count >= FAIR_PLAY_THRESHOLDS.REPEATED_PAIRING_FLAG) {
      await Promise.all([
        recordFairPlayEvent({
          playerId: playerAId,
          matchId,
          eventType: "repeated_pairing",
          severity: "flag",
          metadata: { recentPairings24h: count },
        }),
        recordFairPlayEvent({
          playerId: playerBId,
          matchId,
          eventType: "repeated_pairing",
          severity: "flag",
          metadata: { recentPairings24h: count },
        }),
      ]);
    }
  } catch {
    // Non-fatal
  }
}

export async function recordIntentionalForfeitCheck(
  playerId: string,
  matchId: string,
): Promise<void> {
  try {
    const since = new Date(
      Date.now() - FAIR_PLAY_THRESHOLDS.REPEATED_FORFEIT_HOURS * 3600 * 1000,
    );
    const count = await prisma.multiplayerMatch.count({
      where: {
        forfeitedByPlayerId: playerId,
        completionReason: { in: ["intentional_leave", "disconnect_timeout"] },
        completedAt: { gte: since },
      },
    });
    if (count >= FAIR_PLAY_THRESHOLDS.REPEATED_FORFEIT_FLAG) {
      await recordFairPlayEvent({
        playerId,
        matchId,
        eventType: "repeated_forfeit",
        severity: "flag",
        metadata: { recentForfeits24h: count },
      });
    }
  } catch {
    // Non-fatal
  }
}
