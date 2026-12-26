import {
  getRatingLevel,
  type HistoryMatchTypeFilter,
  type HistoryOutcomeFilter,
  type PlayerAnalyticsResponse,
  type PlayerCategoryPerformanceRow,
  type PlayerMatchHistoryItem,
  type PlayerMatchHistoryResponse,
  type PlayerOpponentPerformanceRow,
  type RatingChartRange,
  type RatingProgressionPoint,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { DEFAULT_CATEGORY_RATING } from "./elo";
import { normalizeCategoryParam } from "./fan-leaderboard.service";

function sanitizeHeadline(headline: string): string {
  return headline.replace(
    /^(csk|mi|rcb|kkr|gt|rr|srh|dc|pbks|lsg)\b/i,
    (m) => m.toUpperCase(),
  );
}

export async function getPlayerMatchHistory(
  playerId: string,
  params: {
    page: number;
    limit: number;
    matchType: HistoryMatchTypeFilter;
    outcome: HistoryOutcomeFilter;
    category: string;
  },
): Promise<PlayerMatchHistoryResponse> {
  const page = Math.max(1, params.page);
  const limit = Math.min(50, Math.max(1, params.limit));

  const andClauses: object[] = [
    {
      OR: [{ playerAId: playerId }, { playerBId: playerId }],
    },
  ];

  if (params.matchType === "ranked") {
    andClauses.push({ matchType: "random", rankedEligible: true });
  } else if (params.matchType === "friendly") {
    andClauses.push({ matchType: "friend" });
  } else if (params.matchType === "rematch") {
    andClauses.push({ matchType: "rematch" });
  }

  if (params.outcome === "win") {
    andClauses.push({ winnerPlayerId: playerId });
  } else if (params.outcome === "loss") {
    andClauses.push({
      winnerPlayerId: { not: null },
      NOT: { winnerPlayerId: playerId },
    });
  } else if (params.outcome === "draw") {
    andClauses.push({ winnerPlayerId: null });
  }

  if (params.category && params.category.toLowerCase() !== "all") {
    andClauses.push({
      category: normalizeCategoryParam(params.category),
    });
  }

  const where = { AND: andClauses };

  const [totalMatches, matches] = await Promise.all([
    prisma.multiplayerMatch.count({ where }),
    prisma.multiplayerMatch.findMany({
      where,
      orderBy: { completedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        matchType: true,
        rankedEligible: true,
        category: true,
        difficultyMode: true,
        playerAId: true,
        playerBId: true,
        playerATeamCode: true,
        playerBTeamCode: true,
        winnerPlayerId: true,
        headline: true,
        completedAt: true,
        ratingHistory: {
          where: { playerId },
          select: {
            oldRating: true,
            newRating: true,
            delta: true,
          },
        },
        deliveries: {
          where: { superOverRound: 0 },
          select: {
            inningsNumber: true,
            batterPlayerId: true,
            runs: true,
            isWicket: true,
          },
        },
      },
    }),
  ]);

  const items: PlayerMatchHistoryItem[] = matches.map((m) => {
    const isA = m.playerAId === playerId;
    const yourTeamCode = (isA ? m.playerATeamCode : m.playerBTeamCode).toUpperCase();
    const opponentTeamCode = (isA ? m.playerBTeamCode : m.playerATeamCode).toUpperCase();

    const outcome: "victory" | "defeat" | "draw" =
      m.winnerPlayerId === null
        ? "draw"
        : m.winnerPlayerId === playerId
          ? "victory"
          : "defeat";

    const matchTypeLabel: "ranked" | "friendly" | "rematch" =
      m.matchType === "friend"
        ? "friendly"
        : m.matchType === "rematch"
          ? "rematch"
          : "ranked";

    const inn1 = { batterId: "", runs: 0, wickets: 0, balls: 0 };
    const inn2 = { batterId: "", runs: 0, wickets: 0, balls: 0 };

    for (const d of m.deliveries) {
      const target = d.inningsNumber === 1 ? inn1 : inn2;
      target.batterId = d.batterPlayerId;
      target.runs += d.runs;
      if (d.isWicket) target.wickets += 1;
      target.balls += 1;
    }

    let yourScore: string | null = null;
    let opponentScore: string | null = null;
    if (inn1.balls > 0) {
      const s = `${inn1.runs}/${inn1.wickets}`;
      if (inn1.batterId === playerId) yourScore = s;
      else opponentScore = s;
    }
    if (inn2.balls > 0) {
      const s = `${inn2.runs}/${inn2.wickets}`;
      if (inn2.batterId === playerId) yourScore = s;
      else opponentScore = s;
    }

    const rh = m.ratingHistory[0] ?? null;

    return {
      matchId: m.id,
      completedAt: m.completedAt.toISOString(),
      matchType: matchTypeLabel,
      rankedEligible: m.rankedEligible,
      category: m.category,
      difficultyMode: m.difficultyMode,
      yourTeamCode,
      opponentTeamCode,
      outcome,
      yourScore,
      opponentScore,
      headline: sanitizeHeadline(m.headline),
      ratingChange: rh
        ? {
            oldRating: rh.oldRating,
            newRating: rh.newRating,
            delta: rh.delta,
          }
        : null,
    };
  });

  return {
    page,
    limit,
    totalMatches,
    totalPages: Math.max(1, Math.ceil(totalMatches / limit)),
    items,
  };
}

export async function getPlayerAnalytics(
  playerId: string,
  params: { category: string; range: RatingChartRange },
): Promise<PlayerAnalyticsResponse> {
  const category = normalizeCategoryParam(params.category);

  const [catRating, allRatingHistory, allMatches] = await Promise.all([
    prisma.playerCategoryRating.findUnique({
      where: {
        playerId_category: {
          playerId,
          category,
        },
      },
    }),
    prisma.playerRatingHistory.findMany({
      where: { playerId, category },
      orderBy: { createdAt: "asc" },
      select: {
        matchId: true,
        oldRating: true,
        newRating: true,
        delta: true,
        matchResult: true,
        opponentTeamCode: true,
        createdAt: true,
      },
    }),
    prisma.multiplayerMatch.findMany({
      where: {
        OR: [{ playerAId: playerId }, { playerBId: playerId }],
      },
      select: {
        id: true,
        category: true,
        playerAId: true,
        playerATeamCode: true,
        playerBTeamCode: true,
        winnerPlayerId: true,
        completionReason: true,
        deliveries: {
          select: {
            superOverRound: true,
            inningsNumber: true,
            batterPlayerId: true,
            bowlerPlayerId: true,
            batterOutcome: true,
            bowlerOutcome: true,
            runs: true,
            isWicket: true,
          },
        },
      },
    }),
  ]);

  const rating = catRating?.rating ?? DEFAULT_CATEGORY_RATING;
  const highestRating = catRating?.highestRating ?? DEFAULT_CATEGORY_RATING;
  const matchesPlayed = catRating?.matchesPlayed ?? 0;
  const wins = catRating?.wins ?? 0;
  const losses = catRating?.losses ?? 0;
  const draws = catRating?.draws ?? 0;
  const totalCatAns =
    (catRating?.correctAnswers ?? 0) +
    (catRating?.incorrectAnswers ?? 0) +
    (catRating?.timeouts ?? 0);

  const slicedHistory =
    params.range === "all"
      ? allRatingHistory
      : allRatingHistory.slice(-Number(params.range));

  const offsetIndex = allRatingHistory.length - slicedHistory.length;
  const ratingProgression: RatingProgressionPoint[] = slicedHistory.map(
    (h, idx) => ({
      matchId: h.matchId,
      index: offsetIndex + idx + 1,
      oldRating: h.oldRating,
      newRating: h.newRating,
      delta: h.delta,
      matchResult: h.matchResult as "win" | "loss" | "draw",
      opponentTeamCode: h.opponentTeamCode.toUpperCase(),
      completedAt: h.createdAt.toISOString(),
    }),
  );

  // Cricket & Breakdown analytics across all completed matches
  let totalFours = 0;
  let totalSixes = 0;
  let totalWicketsTaken = 0;
  let battingRuns = 0;
  let battingBalls = 0;
  let bowlingBalls = 0;
  let bowlingRunsConceded = 0;
  const completedNormalInningsScores: number[] = [];

  const catAgg = new Map<
    string,
    {
      matches: number;
      wins: number;
      losses: number;
      draws: number;
      correct: number;
      totalAns: number;
    }
  >();
  const oppAgg = new Map<
    string,
    { matches: number; wins: number; losses: number; draws: number }
  >();

  for (const m of allMatches) {
    const isA = m.playerAId === playerId;
    const oppTeam = (isA ? m.playerBTeamCode : m.playerATeamCode).toUpperCase();
    const isWin = m.winnerPlayerId === playerId;
    const isDraw = m.winnerPlayerId === null;

    const cRow = catAgg.get(m.category) ?? {
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      correct: 0,
      totalAns: 0,
    };
    cRow.matches += 1;
    if (isDraw) cRow.draws += 1;
    else if (isWin) cRow.wins += 1;
    else cRow.losses += 1;

    const oRow = oppAgg.get(oppTeam) ?? {
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
    };
    oRow.matches += 1;
    if (isDraw) oRow.draws += 1;
    else if (isWin) oRow.wins += 1;
    else oRow.losses += 1;
    oppAgg.set(oppTeam, oRow);

    const normalInn1 = { batterId: "", runs: 0, wickets: 0, balls: 0 };
    const normalInn2 = { batterId: "", runs: 0, wickets: 0, balls: 0 };

    for (const d of m.deliveries) {
      if (d.batterPlayerId === playerId) {
        cRow.totalAns += 1;
        if (d.batterOutcome.toLowerCase() === "correct") cRow.correct += 1;
        battingRuns += d.runs;
        battingBalls += 1;
        if (!d.isWicket && d.runs === 4) totalFours += 1;
        if (!d.isWicket && d.runs === 6) totalSixes += 1;
      }
      if (d.bowlerPlayerId === playerId) {
        cRow.totalAns += 1;
        if (d.bowlerOutcome.toLowerCase() === "correct") cRow.correct += 1;
        bowlingBalls += 1;
        bowlingRunsConceded += d.runs;
        if (d.isWicket) totalWicketsTaken += 1;
      }

      if (d.superOverRound === 0) {
        const inn = d.inningsNumber === 1 ? normalInn1 : normalInn2;
        inn.batterId = d.batterPlayerId;
        inn.runs += d.runs;
        if (d.isWicket) inn.wickets += 1;
        inn.balls += 1;
      }
    }

    catAgg.set(m.category, cRow);

    const isForfeit =
      m.completionReason === "intentional_leave" ||
      m.completionReason === "disconnect_timeout";

    if (
      normalInn1.balls > 0 &&
      normalInn1.batterId === playerId &&
      (!isForfeit || normalInn1.balls >= 6 || normalInn1.wickets >= 2)
    ) {
      completedNormalInningsScores.push(normalInn1.runs);
    }
    if (
      normalInn2.balls > 0 &&
      normalInn2.batterId === playerId &&
      (!isForfeit ||
        normalInn2.balls >= 6 ||
        normalInn2.wickets >= 2 ||
        normalInn2.runs > normalInn1.runs)
    ) {
      completedNormalInningsScores.push(normalInn2.runs);
    }
  }

  const byCategory: PlayerCategoryPerformanceRow[] = Array.from(catAgg.entries())
    .map(([cat, v]) => ({
      category: cat,
      matches: v.matches,
      wins: v.wins,
      losses: v.losses,
      draws: v.draws,
      accuracy:
        v.totalAns > 0 ? Math.round((v.correct / v.totalAns) * 100) : null,
    }))
    .sort((a, b) => b.matches - a.matches || a.category.localeCompare(b.category));

  const byOpponentTeam: PlayerOpponentPerformanceRow[] = Array.from(
    oppAgg.entries(),
  )
    .map(([opp, v]) => ({
      opponentTeamCode: opp,
      matches: v.matches,
      wins: v.wins,
      losses: v.losses,
      draws: v.draws,
      winPercentage:
        v.matches > 0 ? Math.round((v.wins / v.matches) * 100) : null,
    }))
    .sort(
      (a, b) =>
        b.matches - a.matches ||
        a.opponentTeamCode.localeCompare(b.opponentTeamCode),
    );

  return {
    category,
    range: params.range,
    rankedSummary: {
      rating,
      level: getRatingLevel(rating),
      highestRating,
      matchesPlayed,
      wins,
      losses,
      draws,
      winPercentage:
        matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : null,
      accuracy:
        totalCatAns > 0
          ? Math.round(((catRating?.correctAnswers ?? 0) / totalCatAns) * 100)
          : null,
      currentStreak: catRating?.currentStreak ?? 0,
      bestStreak: catRating?.bestStreak ?? 0,
    },
    cricketSummary: {
      totalMatches: allMatches.length,
      highestInningsScore:
        completedNormalInningsScores.length > 0
          ? Math.max(...completedNormalInningsScores)
          : null,
      averageRunsScored:
        completedNormalInningsScores.length > 0
          ? Number(
              (
                completedNormalInningsScores.reduce((a, b) => a + b, 0) /
                completedNormalInningsScores.length
              ).toFixed(1),
            )
          : null,
      totalFours,
      totalSixes,
      totalWicketsTaken,
      batting: {
        runs: battingRuns,
        ballsFaced: battingBalls,
        strikeRate:
          battingBalls > 0
            ? Number(((battingRuns / battingBalls) * 100).toFixed(1))
            : null,
      },
      bowling: {
        ballsBowled: bowlingBalls,
        runsConceded: bowlingRunsConceded,
        wicketsTaken: totalWicketsTaken,
        economy:
          bowlingBalls > 0
            ? Number(((bowlingRunsConceded / bowlingBalls) * 6).toFixed(1))
            : null,
      },
    },
    ratingProgression,
    byCategory,
    byOpponentTeam,
  };
}
