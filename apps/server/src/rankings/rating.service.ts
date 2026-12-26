import { Prisma } from "@prisma/client";
import type {
  MultiplayerCompletionReason,
  PlayerMatchRatingChange,
  PublicPlayerRecentOutcome,
  PublicPlayerStats,
} from "@fanxi/shared";
import { getRatingLevel } from "@fanxi/shared";
import { prisma } from "../config/database";
import { getCurrentSeasonId } from "../utils/season";
import {
  FAN_QUALIFICATION_MIN_MATCHES,
  formatFanLabel,
  getViewerTeamRank,
} from "./fan-leaderboard.service";
import {
  calculatePlayerEloUpdate,
  DEFAULT_CATEGORY_RATING,
  type EloMatchOutcome,
} from "./elo";

export interface MatchPlayerAnswerTotals {
  correctAnswers: number;
  incorrectAnswers: number;
  timeouts: number;
}

export interface SettleRankedMatchParams {
  matchId: string;
  matchType: "random" | "rematch" | "friend";
  friendOrigin: boolean;
  rankedEligible: boolean;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  completionReason: MultiplayerCompletionReason;
  playerAId: string;
  playerBId: string;
  playerATeamCode: string;
  playerBTeamCode: string;
  winnerRole: "A" | "B" | null;
  forfeitedByRole: "A" | "B" | null;
  statsA: MatchPlayerAnswerTotals;
  statsB: MatchPlayerAnswerTotals;
}

export interface SettledMatchRatingsResult {
  settled: boolean;
  playerA: PlayerMatchRatingChange | null;
  playerB: PlayerMatchRatingChange | null;
}

export function isMatchRankedEligibleForRating(params: {
  matchType: "random" | "rematch" | "friend";
  friendOrigin: boolean;
  rankedEligible: boolean;
  completionReason: MultiplayerCompletionReason;
}): boolean {
  if (params.matchType !== "random") return false;
  if (params.friendOrigin) return false;
  if (!params.rankedEligible) return false;
  return (
    params.completionReason === "normal" ||
    params.completionReason === "intentional_leave" ||
    params.completionReason === "disconnect_timeout"
  );
}

function toPublicRatingChange(row: {
  oldRating: number;
  newRating: number;
  delta: number;
  kFactor: number;
  matchResult: string;
  isForfeit: boolean;
  multiplier: number;
}): PlayerMatchRatingChange {
  const oldLevel = getRatingLevel(row.oldRating);
  const newLevel = getRatingLevel(row.newRating);
  return {
    oldRating: row.oldRating,
    newRating: row.newRating,
    delta: row.delta,
    oldLevel,
    newLevel,
    promoted: newLevel !== oldLevel && row.delta > 0,
    kFactor: row.kFactor,
    matchResult: row.matchResult as EloMatchOutcome,
    isForfeit: row.isForfeit,
    multiplier: row.multiplier,
  };
}

export async function getPlayerCategoryRatingValue(
  playerId: string,
  category: string,
): Promise<number> {
  const row = await prisma.playerCategoryRating.findUnique({
    where: {
      playerId_category: {
        playerId,
        category,
      },
    },
    select: { rating: true },
  });
  return row?.rating ?? DEFAULT_CATEGORY_RATING;
}

export async function getMatchRatingChanges(
  matchId: string,
  playerAId: string,
  playerBId: string,
): Promise<{
  playerA: PlayerMatchRatingChange | null;
  playerB: PlayerMatchRatingChange | null;
}> {
  const rows = await prisma.playerRatingHistory.findMany({
    where: { matchId },
  });
  const rowA = rows.find((r) => r.playerId === playerAId);
  const rowB = rows.find((r) => r.playerId === playerBId);
  return {
    playerA: rowA ? toPublicRatingChange(rowA) : null,
    playerB: rowB ? toPublicRatingChange(rowB) : null,
  };
}

async function lockPlayerTeamForSeasonTx(
  tx: Prisma.TransactionClient,
  playerId: string,
  teamCode: string,
  seasonId: string,
  now: Date,
): Promise<void> {
  const existing = await tx.teamMembership.findUnique({
    where: {
      playerId_seasonId: {
        playerId,
        seasonId,
      },
    },
  });

  if (existing) {
    if (!existing.rankedLockedAt) {
      await tx.teamMembership.update({
        where: { id: existing.id },
        data: { rankedLockedAt: now },
      });
    }
    return;
  }

  const team = await tx.team.findUnique({
    where: { code: teamCode.trim().toLowerCase() },
    select: { id: true },
  });
  if (!team) return;

  await tx.teamMembership.create({
    data: {
      playerId,
      teamId: team.id,
      seasonId,
      selectedAt: now,
      rankedLockedAt: now,
    },
  });
}

export async function settleRankedMatchRatings(
  params: SettleRankedMatchParams,
): Promise<SettledMatchRatingsResult> {
  if (!isMatchRankedEligibleForRating(params)) {
    return { settled: false, playerA: null, playerB: null };
  }

  const seasonId = getCurrentSeasonId();
  const now = new Date();
  const isForfeit =
    params.completionReason === "intentional_leave" ||
    params.completionReason === "disconnect_timeout";

  const outcomeA: EloMatchOutcome =
    params.winnerRole === "A"
      ? "win"
      : params.winnerRole === "B"
        ? "loss"
        : "draw";
  const outcomeB: EloMatchOutcome =
    params.winnerRole === "B"
      ? "win"
      : params.winnerRole === "A"
        ? "loss"
        : "draw";

  try {
    return await prisma.$transaction(async (tx) => {
      const existingHistory = await tx.playerRatingHistory.findMany({
        where: { matchId: params.matchId },
      });
      if (existingHistory.length >= 2) {
        const rowA = existingHistory.find((r) => r.playerId === params.playerAId);
        const rowB = existingHistory.find((r) => r.playerId === params.playerBId);
        return {
          settled: true,
          playerA: rowA ? toPublicRatingChange(rowA) : null,
          playerB: rowB ? toPublicRatingChange(rowB) : null,
        };
      }

      const [catA, catB] = await Promise.all([
        tx.playerCategoryRating.upsert({
          where: {
            playerId_category: {
              playerId: params.playerAId,
              category: params.category,
            },
          },
          create: {
            playerId: params.playerAId,
            category: params.category,
            rating: DEFAULT_CATEGORY_RATING,
            highestRating: DEFAULT_CATEGORY_RATING,
          },
          update: {},
        }),
        tx.playerCategoryRating.upsert({
          where: {
            playerId_category: {
              playerId: params.playerBId,
              category: params.category,
            },
          },
          create: {
            playerId: params.playerBId,
            category: params.category,
            rating: DEFAULT_CATEGORY_RATING,
            highestRating: DEFAULT_CATEGORY_RATING,
          },
          update: {},
        }),
      ]);

      const calcA = calculatePlayerEloUpdate({
        rating: catA.rating,
        opponentRating: catB.rating,
        completedRankedGamesInCategory: catA.matchesPlayed,
        outcome: outcomeA,
        isForfeit: isForfeit && params.forfeitedByRole === "A",
      });

      const calcB = calculatePlayerEloUpdate({
        rating: catB.rating,
        opponentRating: catA.rating,
        completedRankedGamesInCategory: catB.matchesPlayed,
        outcome: outcomeB,
        isForfeit: isForfeit && params.forfeitedByRole === "B",
      });

      const historyA = await tx.playerRatingHistory.create({
        data: {
          matchId: params.matchId,
          playerId: params.playerAId,
          category: params.category,
          difficultyMode: params.difficultyMode,
          teamCode: params.playerATeamCode,
          opponentPlayerId: params.playerBId,
          opponentTeamCode: params.playerBTeamCode,
          opponentPreRating: catB.rating,
          oldRating: calcA.oldRating,
          newRating: calcA.newRating,
          delta: calcA.delta,
          expectedScore: calcA.expectedScore,
          actualScore: calcA.actualScore,
          kFactor: calcA.kFactor,
          matchResult: outcomeA,
          completionReason: params.completionReason,
          isForfeit: isForfeit && params.forfeitedByRole === "A",
          multiplier: calcA.multiplier,
        },
      });

      const historyB = await tx.playerRatingHistory.create({
        data: {
          matchId: params.matchId,
          playerId: params.playerBId,
          category: params.category,
          difficultyMode: params.difficultyMode,
          teamCode: params.playerBTeamCode,
          opponentPlayerId: params.playerAId,
          opponentTeamCode: params.playerATeamCode,
          opponentPreRating: catA.rating,
          oldRating: calcB.oldRating,
          newRating: calcB.newRating,
          delta: calcB.delta,
          expectedScore: calcB.expectedScore,
          actualScore: calcB.actualScore,
          kFactor: calcB.kFactor,
          matchResult: outcomeB,
          completionReason: params.completionReason,
          isForfeit: isForfeit && params.forfeitedByRole === "B",
          multiplier: calcB.multiplier,
        },
      });

      const nextStreakA = outcomeA === "win" ? catA.currentStreak + 1 : 0;
      const nextStreakB = outcomeB === "win" ? catB.currentStreak + 1 : 0;

      await Promise.all([
        tx.playerCategoryRating.update({
          where: { id: catA.id },
          data: {
            rating: calcA.newRating,
            highestRating: Math.max(catA.highestRating, calcA.newRating),
            matchesPlayed: { increment: 1 },
            wins: { increment: outcomeA === "win" ? 1 : 0 },
            losses: { increment: outcomeA === "loss" ? 1 : 0 },
            draws: { increment: outcomeA === "draw" ? 1 : 0 },
            currentStreak: nextStreakA,
            bestStreak: Math.max(catA.bestStreak, nextStreakA),
            correctAnswers: { increment: params.statsA.correctAnswers },
            incorrectAnswers: { increment: params.statsA.incorrectAnswers },
            timeouts: { increment: params.statsA.timeouts },
          },
        }),
        tx.playerCategoryRating.update({
          where: { id: catB.id },
          data: {
            rating: calcB.newRating,
            highestRating: Math.max(catB.highestRating, calcB.newRating),
            matchesPlayed: { increment: 1 },
            wins: { increment: outcomeB === "win" ? 1 : 0 },
            losses: { increment: outcomeB === "loss" ? 1 : 0 },
            draws: { increment: outcomeB === "draw" ? 1 : 0 },
            currentStreak: nextStreakB,
            bestStreak: Math.max(catB.bestStreak, nextStreakB),
            correctAnswers: { increment: params.statsB.correctAnswers },
            incorrectAnswers: { increment: params.statsB.incorrectAnswers },
            timeouts: { increment: params.statsB.timeouts },
          },
        }),
        tx.anonymousPlayer.update({
          where: { id: params.playerAId },
          data: {
            matchesPlayed: { increment: 1 },
            wins: { increment: outcomeA === "win" ? 1 : 0 },
            losses: { increment: outcomeA === "loss" ? 1 : 0 },
            draws: { increment: outcomeA === "draw" ? 1 : 0 },
            questionsAnswered: {
              increment:
                params.statsA.correctAnswers +
                params.statsA.incorrectAnswers +
                params.statsA.timeouts,
            },
            questionsCorrect: { increment: params.statsA.correctAnswers },
            lastActiveAt: now,
          },
        }),
        tx.anonymousPlayer.update({
          where: { id: params.playerBId },
          data: {
            matchesPlayed: { increment: 1 },
            wins: { increment: outcomeB === "win" ? 1 : 0 },
            losses: { increment: outcomeB === "loss" ? 1 : 0 },
            draws: { increment: outcomeB === "draw" ? 1 : 0 },
            questionsAnswered: {
              increment:
                params.statsB.correctAnswers +
                params.statsB.incorrectAnswers +
                params.statsB.timeouts,
            },
            questionsCorrect: { increment: params.statsB.correctAnswers },
            lastActiveAt: now,
          },
        }),
        lockPlayerTeamForSeasonTx(
          tx,
          params.playerAId,
          params.playerATeamCode,
          seasonId,
          now,
        ),
        lockPlayerTeamForSeasonTx(
          tx,
          params.playerBId,
          params.playerBTeamCode,
          seasonId,
          now,
        ),
      ]);

      return {
        settled: true,
        playerA: toPublicRatingChange(historyA),
        playerB: toPublicRatingChange(historyB),
      };
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const existing = await getMatchRatingChanges(
        params.matchId,
        params.playerAId,
        params.playerBId,
      );
      return {
        settled: true,
        playerA: existing.playerA,
        playerB: existing.playerB,
      };
    }
    throw err;
  }
}

export async function buildCategoryPlayerStats(params: {
  playerId: string;
  category: string;
  selectedTeamCode: string | null;
  selectedTeamName: string | null;
  teamLockedForSeason: boolean;
  seasonId: string;
}): Promise<PublicPlayerStats> {
  const [playerRow, catStats, recentRows, teamRank] = await Promise.all([
    prisma.anonymousPlayer.findUnique({
      where: { id: params.playerId },
      select: {
        fanNumber: true,
        selectedTeam: { select: { shortName: true } },
      },
    }),
    prisma.playerCategoryRating.findUnique({
      where: {
        playerId_category: {
          playerId: params.playerId,
          category: params.category,
        },
      },
    }),
    prisma.playerRatingHistory.findMany({
      where: {
        playerId: params.playerId,
        category: params.category,
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    getViewerTeamRank({
      playerId: params.playerId,
      teamCode: params.selectedTeamCode,
      category: params.category,
    }),
  ]);

  const rating = catStats?.rating ?? DEFAULT_CATEGORY_RATING;
  const highestRating = catStats?.highestRating ?? DEFAULT_CATEGORY_RATING;
  const matchesPlayed = catStats?.matchesPlayed ?? 0;
  const wins = catStats?.wins ?? 0;
  const losses = catStats?.losses ?? 0;
  const draws = catStats?.draws ?? 0;
  const currentStreak = catStats?.currentStreak ?? 0;
  const bestStreak = catStats?.bestStreak ?? 0;
  const correctAnswers = catStats?.correctAnswers ?? 0;
  const incorrectAnswers = catStats?.incorrectAnswers ?? 0;
  const timeouts = catStats?.timeouts ?? 0;
  const totalAnswered = correctAnswers + incorrectAnswers + timeouts;

  const accuracy =
    totalAnswered > 0 ? Math.round((correctAnswers / totalAnswered) * 100) : null;
  const winPercentage =
    matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : null;

  const recentOutcomes: PublicPlayerRecentOutcome[] = recentRows.map((r) => ({
    matchId: r.matchId,
    result: r.matchResult as EloMatchOutcome,
    delta: r.delta,
    newRating: r.newRating,
    opponentTeamCode: r.opponentTeamCode,
    completedAt: r.createdAt.toISOString(),
  }));

  const fanNumber = playerRow?.fanNumber ?? 0;
  const fanLabel = formatFanLabel(
    playerRow?.selectedTeam?.shortName ?? params.selectedTeamCode,
    fanNumber,
  );

  return {
    fanNumber,
    fanLabel,
    selectedTeamCode: params.selectedTeamCode,
    selectedTeamName: params.selectedTeamName,
    category: params.category,
    rating,
    level: getRatingLevel(rating),
    teamRank,
    qualificationMinMatches: FAN_QUALIFICATION_MIN_MATCHES,
    highestRating,
    matchesPlayed,
    wins,
    losses,
    draws,
    winPercentage,
    accuracy,
    currentStreak,
    bestStreak,
    correctAnswers,
    incorrectAnswers,
    timeouts,
    recentOutcomes,
    teamLockedForSeason: params.teamLockedForSeason,
    seasonId: params.seasonId,
  };
}
