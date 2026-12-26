import { Prisma } from "@prisma/client";
import type {
  MultiplayerCompletionReason,
  TeamMatchContribution,
  TeamPeriodContributionSnapshot,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import {
  getCurrentDayKey,
  getCurrentSeasonId,
  getCurrentWeekId,
} from "../utils/season";
import {
  calculateTeamAccuracy,
  calculateTeamEloUpdate,
  TEAM_DAILY_CONTRIBUTION_LIMIT,
  TEAM_DEFAULT_RATING,
  TEAM_QUALIFICATION_THRESHOLDS,
  type TeamMatchOutcome,
  type TeamRankingPeriodType,
} from "./team-elo";
import type { MatchPlayerAnswerTotals } from "./rating.service";

export interface SettleTeamRatingsParams {
  matchId: string;
  matchType: "random" | "rematch" | "friend";
  friendOrigin: boolean;
  rankedEligible: boolean;
  completionReason: MultiplayerCompletionReason;
  completedAt?: Date;
  playerAId: string;
  playerBId: string;
  playerATeamCode: string;
  playerBTeamCode: string;
  winnerRole: "A" | "B" | null;
  statsA: MatchPlayerAnswerTotals;
  statsB: MatchPlayerAnswerTotals;
}

export interface SettledTeamRatingsResult {
  status: "applied" | "excluded" | "not_applicable";
  A: TeamMatchContribution | null;
  B: TeamMatchContribution | null;
}

function toPeriodSnapshot(row: {
  periodType: string;
  periodKey: string;
  oldAdjustedRating: number;
  newAdjustedRating: number;
  matchesPlayedAfter: number;
}): TeamPeriodContributionSnapshot {
  const periodType = row.periodType as TeamRankingPeriodType;
  const threshold = TEAM_QUALIFICATION_THRESHOLDS[periodType];
  const roundedOldAdjusted = Math.round(row.oldAdjustedRating);
  const roundedNewAdjusted = Math.round(row.newAdjustedRating);

  return {
    periodType,
    periodKey: row.periodKey,
    oldAdjustedRating: row.oldAdjustedRating,
    newAdjustedRating: row.newAdjustedRating,
    roundedOldAdjusted,
    roundedNewAdjusted,
    roundedDelta: roundedNewAdjusted - roundedOldAdjusted,
    matchesPlayed: row.matchesPlayedAfter,
    qualificationThreshold: threshold,
    isProvisional: row.matchesPlayedAfter < threshold,
  };
}

function buildContributionForTeam(
  teamCode: string,
  historyRows: Array<{
    teamCode: string;
    periodType: string;
    periodKey: string;
    oldAdjustedRating: number;
    newAdjustedRating: number;
    matchesPlayedAfter: number;
  }>,
): TeamMatchContribution {
  const normalized = teamCode.toLowerCase();
  const mine = historyRows.filter((r) => r.teamCode.toLowerCase() === normalized);
  const seasonRow = mine.find((r) => r.periodType === "SEASON");
  const weekRow = mine.find((r) => r.periodType === "WEEK");
  const allTimeRow = mine.find((r) => r.periodType === "ALL_TIME");

  return {
    status: "applied",
    teamCode: normalized,
    exclusionReason: null,
    dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
    season: seasonRow ? toPeriodSnapshot(seasonRow) : null,
    week: weekRow ? toPeriodSnapshot(weekRow) : null,
    allTime: allTimeRow ? toPeriodSnapshot(allTimeRow) : null,
  };
}

export function checkTeamRatingEligibility(params: {
  matchType: "random" | "rematch" | "friend";
  friendOrigin: boolean;
  rankedEligible: boolean;
  completionReason: MultiplayerCompletionReason;
  playerATeamCode: string;
  playerBTeamCode: string;
}): { eligible: true } | { eligible: false; reason: string; applicable: boolean } {
  if (params.matchType === "friend" || params.friendOrigin) {
    return {
      eligible: false,
      applicable: false,
      reason: "Friend matches do not contribute to global IPL team ratings.",
    };
  }
  if (params.matchType === "rematch") {
    return {
      eligible: false,
      applicable: false,
      reason: "Rematches do not contribute to global IPL team ratings.",
    };
  }
  if (
    params.completionReason === "both_disconnected" ||
    params.completionReason === "server_error"
  ) {
    return {
      eligible: false,
      applicable: true,
      reason: "Abandoned or errored matches do not contribute to team ratings.",
    };
  }
  if (!params.rankedEligible || params.matchType !== "random") {
    return {
      eligible: false,
      applicable: false,
      reason: "Unranked matches do not contribute to global IPL team ratings.",
    };
  }
  if (
    params.playerATeamCode.trim().toLowerCase() ===
    params.playerBTeamCode.trim().toLowerCase()
  ) {
    return {
      eligible: false,
      applicable: true,
      reason: "Same-team matches do not contribute to global IPL team ratings.",
    };
  }
  return { eligible: true };
}

export async function settleTeamRatings(
  params: SettleTeamRatingsParams,
): Promise<SettledTeamRatingsResult> {
  const teamACode = params.playerATeamCode.trim().toLowerCase();
  const teamBCode = params.playerBTeamCode.trim().toLowerCase();

  const eligibility = checkTeamRatingEligibility({
    matchType: params.matchType,
    friendOrigin: params.friendOrigin,
    rankedEligible: params.rankedEligible,
    completionReason: params.completionReason,
    playerATeamCode: teamACode,
    playerBTeamCode: teamBCode,
  });

  if (!eligibility.eligible) {
    if (!eligibility.applicable) {
      return { status: "not_applicable", A: null, B: null };
    }
    await prisma.multiplayerMatch.update({
      where: { id: params.matchId },
      data: {
        teamContributionStatus: "excluded",
        teamExclusionReason: eligibility.reason,
      },
    });
    return {
      status: "excluded",
      A: {
        status: "excluded",
        teamCode: teamACode,
        exclusionReason: eligibility.reason,
        dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
        season: null,
        week: null,
        allTime: null,
      },
      B: {
        status: "excluded",
        teamCode: teamBCode,
        exclusionReason: eligibility.reason,
        dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
        season: null,
        week: null,
        allTime: null,
      },
    };
  }

  const completedAt = params.completedAt ?? new Date();
  const dayKey = getCurrentDayKey(completedAt);
  const periods: Array<{ periodType: TeamRankingPeriodType; periodKey: string }> = [
    { periodType: "SEASON", periodKey: getCurrentSeasonId(completedAt) },
    { periodType: "WEEK", periodKey: getCurrentWeekId(completedAt) },
    { periodType: "ALL_TIME", periodKey: "ALL_TIME" },
  ];

  const outcomeA: TeamMatchOutcome =
    params.winnerRole === "A"
      ? "win"
      : params.winnerRole === "B"
        ? "loss"
        : "draw";
  const outcomeB: TeamMatchOutcome =
    params.winnerRole === "B"
      ? "win"
      : params.winnerRole === "A"
        ? "loss"
        : "draw";

  const sortedPlayerIds = [params.playerAId, params.playerBId].sort();
  const sortedTeamCodes = [teamACode, teamBCode].sort();

  try {
    return await prisma.$transaction(async (tx) => {
      const existingMatch = await tx.multiplayerMatch.findUnique({
        where: { id: params.matchId },
        select: { teamContributionStatus: true, teamExclusionReason: true },
      });

      const existingHistory = await tx.teamRatingHistory.findMany({
        where: { matchId: params.matchId },
      });

      if (existingHistory.length >= 6 || existingMatch?.teamContributionStatus === "applied") {
        return {
          status: "applied",
          A: buildContributionForTeam(teamACode, existingHistory),
          B: buildContributionForTeam(teamBCode, existingHistory),
        };
      }

      if (existingMatch?.teamContributionStatus === "excluded") {
        const reason =
          existingMatch.teamExclusionReason ??
          "Match excluded from team ratings.";
        return {
          status: "excluded",
          A: {
            status: "excluded",
            teamCode: teamACode,
            exclusionReason: reason,
            dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
            season: null,
            week: null,
            allTime: null,
          },
          B: {
            status: "excluded",
            teamCode: teamBCode,
            exclusionReason: reason,
            dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
            season: null,
            week: null,
            allTime: null,
          },
        };
      }

      // Consistent lock ordering for daily contribution records
      const dailyRows = new Map<string, { id: string; contributionsUsed: number }>();
      for (const pid of sortedPlayerIds) {
        const row = await tx.teamDailyContribution.upsert({
          where: {
            playerId_dayKey: {
              playerId: pid,
              dayKey,
            },
          },
          create: {
            playerId: pid,
            dayKey,
            contributionsUsed: 0,
          },
          update: {},
        });
        dailyRows.set(pid, row);
      }

      const dailyA = dailyRows.get(params.playerAId)!;
      const dailyB = dailyRows.get(params.playerBId)!;

      if (
        dailyA.contributionsUsed >= TEAM_DAILY_CONTRIBUTION_LIMIT ||
        dailyB.contributionsUsed >= TEAM_DAILY_CONTRIBUTION_LIMIT
      ) {
        const reason = `Daily team contribution limit (${TEAM_DAILY_CONTRIBUTION_LIMIT} eligible matches per day in IST) reached. Individual ratings still updated.`;
        await tx.multiplayerMatch.update({
          where: { id: params.matchId },
          data: {
            teamContributionStatus: "excluded",
            teamExclusionReason: reason,
          },
        });
        return {
          status: "excluded",
          A: {
            status: "excluded",
            teamCode: teamACode,
            exclusionReason: reason,
            dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
            season: null,
            week: null,
            allTime: null,
          },
          B: {
            status: "excluded",
            teamCode: teamBCode,
            exclusionReason: reason,
            dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
            season: null,
            week: null,
            allTime: null,
          },
        };
      }

      // Increment 1 contribution per player per match (not 3 for 3 periods)
      for (const pid of sortedPlayerIds) {
        await tx.teamDailyContribution.update({
          where: {
            playerId_dayKey: {
              playerId: pid,
              dayKey,
            },
          },
          data: {
            contributionsUsed: { increment: 1 },
          },
        });
      }

      const createdHistoryRows: Array<{
        teamCode: string;
        periodType: string;
        periodKey: string;
        oldAdjustedRating: number;
        newAdjustedRating: number;
        matchesPlayedAfter: number;
      }> = [];

      for (const { periodType, periodKey } of periods) {
        const periodRows = new Map<
          string,
          {
            id: string;
            rawRating: number;
            adjustedRating: number;
            matchesPlayed: number;
            correctAnswers: number;
            incorrectAnswers: number;
            timeouts: number;
            currentStreak: number;
            bestStreak: number;
          }
        >();

        // Lock TeamRatingPeriod rows in lexicographical teamCode order to prevent deadlocks
        for (const tCode of sortedTeamCodes) {
          const row = await tx.teamRatingPeriod.upsert({
            where: {
              teamCode_periodType_periodKey: {
                teamCode: tCode,
                periodType,
                periodKey,
              },
            },
            create: {
              teamCode: tCode,
              periodType,
              periodKey,
              rawRating: TEAM_DEFAULT_RATING,
              adjustedRating: TEAM_DEFAULT_RATING,
              previousRawRating: TEAM_DEFAULT_RATING,
              previousAdjustedRating: TEAM_DEFAULT_RATING,
            },
            update: {},
          });
          periodRows.set(tCode, row);
        }

        const rowA = periodRows.get(teamACode)!;
        const rowB = periodRows.get(teamBCode)!;

        const calcA = calculateTeamEloUpdate({
          rawRating: rowA.rawRating,
          opponentRawRating: rowB.rawRating,
          matchesPlayedBefore: rowA.matchesPlayed,
          outcome: outcomeA,
        });
        const calcB = calculateTeamEloUpdate({
          rawRating: rowB.rawRating,
          opponentRawRating: rowA.rawRating,
          matchesPlayedBefore: rowB.matchesPlayed,
          outcome: outcomeB,
        });

        const nextCorrectA = rowA.correctAnswers + params.statsA.correctAnswers;
        const nextIncorrectA =
          rowA.incorrectAnswers + params.statsA.incorrectAnswers;
        const nextTimeoutsA = rowA.timeouts + params.statsA.timeouts;
        const nextAccuracyA = calculateTeamAccuracy(
          nextCorrectA,
          nextIncorrectA,
          nextTimeoutsA,
        );
        const nextStreakA = outcomeA === "win" ? rowA.currentStreak + 1 : 0;

        const nextCorrectB = rowB.correctAnswers + params.statsB.correctAnswers;
        const nextIncorrectB =
          rowB.incorrectAnswers + params.statsB.incorrectAnswers;
        const nextTimeoutsB = rowB.timeouts + params.statsB.timeouts;
        const nextAccuracyB = calculateTeamAccuracy(
          nextCorrectB,
          nextIncorrectB,
          nextTimeoutsB,
        );
        const nextStreakB = outcomeB === "win" ? rowB.currentStreak + 1 : 0;

        const histA = await tx.teamRatingHistory.create({
          data: {
            matchId: params.matchId,
            teamCode: teamACode,
            opponentTeamCode: teamBCode,
            periodType,
            periodKey,
            oldRawRating: calcA.oldRawRating,
            newRawRating: calcA.newRawRating,
            rawDelta: calcA.rawDelta,
            oldAdjustedRating: calcA.oldAdjustedRating,
            newAdjustedRating: calcA.newAdjustedRating,
            adjustedDelta: calcA.adjustedDelta,
            opponentPreRawRating: rowB.rawRating,
            expectedScore: calcA.expectedScore,
            actualScore: calcA.actualScore,
            matchResult: outcomeA,
            completionReason: params.completionReason,
            matchesPlayedAfter: calcA.matchesPlayedAfter,
          },
        });

        const histB = await tx.teamRatingHistory.create({
          data: {
            matchId: params.matchId,
            teamCode: teamBCode,
            opponentTeamCode: teamACode,
            periodType,
            periodKey,
            oldRawRating: calcB.oldRawRating,
            newRawRating: calcB.newRawRating,
            rawDelta: calcB.rawDelta,
            oldAdjustedRating: calcB.oldAdjustedRating,
            newAdjustedRating: calcB.newAdjustedRating,
            adjustedDelta: calcB.adjustedDelta,
            opponentPreRawRating: rowA.rawRating,
            expectedScore: calcB.expectedScore,
            actualScore: calcB.actualScore,
            matchResult: outcomeB,
            completionReason: params.completionReason,
            matchesPlayedAfter: calcB.matchesPlayedAfter,
          },
        });

        createdHistoryRows.push(histA, histB);

        await Promise.all([
          tx.teamRatingPeriod.update({
            where: { id: rowA.id },
            data: {
              rawRating: calcA.newRawRating,
              adjustedRating: calcA.newAdjustedRating,
              previousRawRating: calcA.oldRawRating,
              previousAdjustedRating: calcA.oldAdjustedRating,
              lastDelta: calcA.adjustedDelta,
              matchesPlayed: { increment: 1 },
              wins: { increment: outcomeA === "win" ? 1 : 0 },
              losses: { increment: outcomeA === "loss" ? 1 : 0 },
              draws: { increment: outcomeA === "draw" ? 1 : 0 },
              correctAnswers: nextCorrectA,
              incorrectAnswers: nextIncorrectA,
              timeouts: nextTimeoutsA,
              accuracy: nextAccuracyA,
              currentStreak: nextStreakA,
              bestStreak: Math.max(rowA.bestStreak, nextStreakA),
            },
          }),
          tx.teamRatingPeriod.update({
            where: { id: rowB.id },
            data: {
              rawRating: calcB.newRawRating,
              adjustedRating: calcB.newAdjustedRating,
              previousRawRating: calcB.oldRawRating,
              previousAdjustedRating: calcB.oldAdjustedRating,
              lastDelta: calcB.adjustedDelta,
              matchesPlayed: { increment: 1 },
              wins: { increment: outcomeB === "win" ? 1 : 0 },
              losses: { increment: outcomeB === "loss" ? 1 : 0 },
              draws: { increment: outcomeB === "draw" ? 1 : 0 },
              correctAnswers: nextCorrectB,
              incorrectAnswers: nextIncorrectB,
              timeouts: nextTimeoutsB,
              accuracy: nextAccuracyB,
              currentStreak: nextStreakB,
              bestStreak: Math.max(rowB.bestStreak, nextStreakB),
            },
          }),
        ]);
      }

      await tx.multiplayerMatch.update({
        where: { id: params.matchId },
        data: {
          teamContributionStatus: "applied",
          teamExclusionReason: null,
        },
      });

      return {
        status: "applied",
        A: buildContributionForTeam(teamACode, createdHistoryRows),
        B: buildContributionForTeam(teamBCode, createdHistoryRows),
      };
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const existingHistory = await prisma.teamRatingHistory.findMany({
        where: { matchId: params.matchId },
      });
      return {
        status: "applied",
        A: buildContributionForTeam(teamACode, existingHistory),
        B: buildContributionForTeam(teamBCode, existingHistory),
      };
    }
    throw err;
  }
}
