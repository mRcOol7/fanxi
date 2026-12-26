import type {
  TeamLeaderboardOutcome,
  TeamLeaderboardPeriodParam,
  TeamLeaderboardResponse,
  TeamLeaderboardRow,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { getSeasonBounds, getWeekBounds } from "../utils/season";
import {
  TEAM_DAILY_CONTRIBUTION_LIMIT,
  TEAM_DEFAULT_RATING,
  TEAM_QUALIFICATION_THRESHOLDS,
  type TeamRankingPeriodType,
} from "./team-elo";

export async function getTeamLeaderboard(
  period: TeamLeaderboardPeriodParam,
  now: Date = new Date(),
): Promise<TeamLeaderboardResponse> {
  let periodType: TeamRankingPeriodType;
  let periodKey: string;
  let displayName: string;
  let startsAtMs: number | null;
  let endsAtMs: number | null;

  if (period === "season") {
    periodType = "SEASON";
    const bounds = getSeasonBounds(now);
    periodKey = bounds.periodKey;
    displayName = bounds.displayName;
    startsAtMs = bounds.startsAtMs;
    endsAtMs = bounds.endsAtMs;
  } else if (period === "week") {
    periodType = "WEEK";
    const bounds = getWeekBounds(now);
    periodKey = bounds.periodKey;
    displayName = bounds.displayName;
    startsAtMs = bounds.startsAtMs;
    endsAtMs = bounds.endsAtMs;
  } else {
    periodType = "ALL_TIME";
    periodKey = "ALL_TIME";
    displayName = "All Time";
    startsAtMs = null;
    endsAtMs = null;
  }

  const threshold = TEAM_QUALIFICATION_THRESHOLDS[periodType];

  const [teams, periodRows, uniqueMatchGroups, recentHistoryRows] =
    await Promise.all([
      prisma.team.findMany({
        where: { isActive: true },
        orderBy: { code: "asc" },
      }),
      prisma.teamRatingPeriod.findMany({
        where: { periodType, periodKey },
      }),
      prisma.teamRatingHistory.groupBy({
        by: ["matchId"],
        where: { periodType, periodKey },
      }),
      prisma.teamRatingHistory.findMany({
        where: { periodType, periodKey },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          teamCode: true,
          opponentTeamCode: true,
          matchResult: true,
          adjustedDelta: true,
          createdAt: true,
        },
      }),
    ]);

  const periodMap = new Map(
    periodRows.map((r) => [r.teamCode.toLowerCase(), r]),
  );

  const historyMap = new Map<string, TeamLeaderboardOutcome[]>();
  for (const h of recentHistoryRows) {
    const code = h.teamCode.toLowerCase();
    const list = historyMap.get(code) ?? [];
    if (list.length < 5) {
      list.push({
        result: h.matchResult as "win" | "loss" | "draw",
        opponentTeamCode: h.opponentTeamCode.toUpperCase(),
        adjustedDelta: Number(h.adjustedDelta.toFixed(2)),
        completedAt: h.createdAt.toISOString(),
      });
      historyMap.set(code, list);
    }
  }

  const baseRows: TeamLeaderboardRow[] = teams.map((team) => {
    const code = team.code.toLowerCase();
    const stats = periodMap.get(code);
    const matchesPlayed = stats?.matchesPlayed ?? 0;
    const wins = stats?.wins ?? 0;
    const losses = stats?.losses ?? 0;
    const draws = stats?.draws ?? 0;
    const adjustedRating = stats?.adjustedRating ?? TEAM_DEFAULT_RATING;
    const roundedRating = Math.round(adjustedRating);
    const winPercentage =
      matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : null;
    const accuracy =
      stats?.accuracy !== null && stats?.accuracy !== undefined
        ? Math.round(stats.accuracy)
        : null;

    const status: TeamLeaderboardRow["status"] =
      matchesPlayed >= threshold
        ? "qualified"
        : matchesPlayed > 0
          ? "provisional"
          : "unranked";

    return {
      rank: null,
      teamCode: code,
      shortName: team.shortName.toUpperCase(),
      fullName: team.fullName,
      logoPath: team.logoPath,
      primaryColor: team.primaryColor,
      status,
      adjustedRating,
      roundedRating,
      matchesPlayed,
      wins,
      losses,
      draws,
      winPercentage,
      accuracy,
      currentStreak: stats?.currentStreak ?? 0,
      bestStreak: stats?.bestStreak ?? 0,
      qualificationThreshold: threshold,
      qualificationProgress: Math.min(1, matchesPlayed / threshold),
      recentOutcomes: historyMap.get(code) ?? [],
    };
  });

  const qualified = baseRows
    .filter((r) => r.status === "qualified")
    .sort((a, b) => {
      if (b.adjustedRating !== a.adjustedRating) {
        return b.adjustedRating - a.adjustedRating;
      }
      return a.teamCode.localeCompare(b.teamCode);
    });

  let currentRank = 1;
  for (let i = 0; i < qualified.length; i++) {
    if (i > 0 && qualified[i]!.adjustedRating < qualified[i - 1]!.adjustedRating) {
      currentRank = i + 1;
    }
    qualified[i]!.rank = currentRank;
  }

  const provisional = baseRows
    .filter((r) => r.status === "provisional")
    .sort((a, b) => {
      if (b.matchesPlayed !== a.matchesPlayed) {
        return b.matchesPlayed - a.matchesPlayed;
      }
      if (b.adjustedRating !== a.adjustedRating) {
        return b.adjustedRating - a.adjustedRating;
      }
      return a.teamCode.localeCompare(b.teamCode);
    });

  const unranked = baseRows
    .filter((r) => r.status === "unranked")
    .sort((a, b) => a.teamCode.localeCompare(b.teamCode));

  return {
    period,
    periodType,
    periodKey,
    displayName,
    startsAtMs,
    endsAtMs,
    serverNowMs: now.getTime(),
    totalMatches: uniqueMatchGroups.length,
    qualificationThreshold: threshold,
    thresholds: {
      season: TEAM_QUALIFICATION_THRESHOLDS.SEASON,
      week: TEAM_QUALIFICATION_THRESHOLDS.WEEK,
      allTime: TEAM_QUALIFICATION_THRESHOLDS.ALL_TIME,
    },
    dailyLimit: TEAM_DAILY_CONTRIBUTION_LIMIT,
    teams: [...qualified, ...provisional, ...unranked],
  };
}
