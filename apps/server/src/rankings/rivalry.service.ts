import type {
  HeadToHeadCategoryBreakdown,
  HeadToHeadEncounter,
  HeadToHeadTeamStats,
  TeamHeadToHeadResponse,
  TeamLeaderboardPeriodParam,
  TeamRivalSummaryRow,
  TeamRivalsListResponse,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { AppError } from "../middleware/error.middleware";
import { getSeasonBounds, getWeekBounds } from "../utils/season";
import type { TeamRankingPeriodType } from "./team-elo";

function resolvePeriodMeta(
  period: TeamLeaderboardPeriodParam,
  now: Date = new Date(),
): {
  period: TeamLeaderboardPeriodParam;
  periodType: TeamRankingPeriodType;
  periodKey: string;
  displayName: string;
  startsAtMs: number | null;
  endsAtMs: number | null;
} {
  if (period === "season") {
    const b = getSeasonBounds(now);
    return {
      period,
      periodType: "SEASON",
      periodKey: b.periodKey,
      displayName: b.displayName,
      startsAtMs: b.startsAtMs,
      endsAtMs: b.endsAtMs,
    };
  }
  if (period === "week") {
    const b = getWeekBounds(now);
    return {
      period,
      periodType: "WEEK",
      periodKey: b.periodKey,
      displayName: b.displayName,
      startsAtMs: b.startsAtMs,
      endsAtMs: b.endsAtMs,
    };
  }
  return {
    period,
    periodType: "ALL_TIME",
    periodKey: "ALL_TIME",
    displayName: "All Time",
    startsAtMs: null,
    endsAtMs: null,
  };
}

function sanitizeHeadline(headline: string): string {
  return headline.replace(
    /^(csk|mi|rcb|kkr|gt|rr|srh|dc|pbks|lsg)\b/i,
    (m) => m.toUpperCase(),
  );
}

export async function getTeamRivalsList(
  teamCodeRaw: string,
  period: TeamLeaderboardPeriodParam,
  now: Date = new Date(),
): Promise<TeamRivalsListResponse> {
  const teamCode = teamCodeRaw.trim().toLowerCase();
  const teams = await prisma.team.findMany({
    where: { isActive: true },
    orderBy: { code: "asc" },
  });

  const targetTeam = teams.find((t) => t.code.toLowerCase() === teamCode);
  if (!targetTeam) {
    throw new AppError("Invalid or inactive IPL team.", 404);
  }

  const meta = resolvePeriodMeta(period, now);
  const completedAtFilter =
    meta.startsAtMs !== null && meta.endsAtMs !== null
      ? { gte: new Date(meta.startsAtMs), lt: new Date(meta.endsAtMs) }
      : undefined;

  const matches = await prisma.multiplayerMatch.findMany({
    where: {
      teamContributionStatus: "applied",
      ...(completedAtFilter ? { completedAt: completedAtFilter } : {}),
      OR: [
        { playerATeamCode: { equals: teamCode, mode: "insensitive" } },
        { playerBTeamCode: { equals: teamCode, mode: "insensitive" } },
      ],
    },
    select: {
      playerATeamCode: true,
      playerBTeamCode: true,
      winnerTeamCode: true,
    },
  });

  const aggMap = new Map<
    string,
    { matches: number; wins: number; losses: number; draws: number }
  >();

  for (const m of matches) {
    const a = m.playerATeamCode.toLowerCase();
    const b = m.playerBTeamCode.toLowerCase();
    const opp = a === teamCode ? b : a;
    if (opp === teamCode) continue;

    const entry = aggMap.get(opp) ?? {
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
    };
    entry.matches += 1;
    const winner = m.winnerTeamCode?.toLowerCase() ?? null;
    if (!winner) {
      entry.draws += 1;
    } else if (winner === teamCode) {
      entry.wins += 1;
    } else {
      entry.losses += 1;
    }
    aggMap.set(opp, entry);
  }

  const rivals: TeamRivalSummaryRow[] = teams
    .filter((t) => t.code.toLowerCase() !== teamCode)
    .map((opp) => {
      const oppCode = opp.code.toLowerCase();
      const s = aggMap.get(oppCode) ?? {
        matches: 0,
        wins: 0,
        losses: 0,
        draws: 0,
      };
      return {
        opponentCode: oppCode,
        opponentShortName: opp.shortName.toUpperCase(),
        opponentFullName: opp.fullName,
        opponentLogoPath: opp.logoPath,
        opponentPrimaryColor: opp.primaryColor,
        matchesPlayed: s.matches,
        wins: s.wins,
        losses: s.losses,
        draws: s.draws,
        winPercentage:
          s.matches > 0 ? Math.round((s.wins / s.matches) * 100) : null,
      };
    })
    .sort((a, b) => {
      if (b.matchesPlayed !== a.matchesPlayed) {
        return b.matchesPlayed - a.matchesPlayed;
      }
      if (b.wins !== a.wins) {
        return b.wins - a.wins;
      }
      return a.opponentCode.localeCompare(b.opponentCode);
    });

  return {
    period: meta.period,
    periodType: meta.periodType,
    periodKey: meta.periodKey,
    displayName: meta.displayName,
    startsAtMs: meta.startsAtMs,
    endsAtMs: meta.endsAtMs,
    serverNowMs: now.getTime(),
    team: {
      code: targetTeam.code.toLowerCase(),
      shortName: targetTeam.shortName.toUpperCase(),
      fullName: targetTeam.fullName,
      logoPath: targetTeam.logoPath,
      primaryColor: targetTeam.primaryColor,
    },
    rivals,
  };
}

export async function getTeamHeadToHead(
  teamCodeRaw: string,
  opponentCodeRaw: string,
  period: TeamLeaderboardPeriodParam,
  now: Date = new Date(),
): Promise<TeamHeadToHeadResponse> {
  const teamCode = teamCodeRaw.trim().toLowerCase();
  const opponentCode = opponentCodeRaw.trim().toLowerCase();

  if (teamCode === opponentCode) {
    throw new AppError("Select two different IPL franchises.", 400);
  }

  const teams = await prisma.team.findMany({
    where: {
      isActive: true,
      code: { in: [teamCode, opponentCode] },
    },
  });

  const teamMeta = teams.find((t) => t.code.toLowerCase() === teamCode);
  const oppMeta = teams.find((t) => t.code.toLowerCase() === opponentCode);
  if (!teamMeta || !oppMeta) {
    throw new AppError("Invalid or inactive IPL team.", 404);
  }

  const meta = resolvePeriodMeta(period, now);
  const completedAtFilter =
    meta.startsAtMs !== null && meta.endsAtMs !== null
      ? { gte: new Date(meta.startsAtMs), lt: new Date(meta.endsAtMs) }
      : undefined;

  const matches = await prisma.multiplayerMatch.findMany({
    where: {
      teamContributionStatus: "applied",
      ...(completedAtFilter ? { completedAt: completedAtFilter } : {}),
      OR: [
        {
          playerATeamCode: { equals: teamCode, mode: "insensitive" },
          playerBTeamCode: { equals: opponentCode, mode: "insensitive" },
        },
        {
          playerATeamCode: { equals: opponentCode, mode: "insensitive" },
          playerBTeamCode: { equals: teamCode, mode: "insensitive" },
        },
      ],
    },
    orderBy: { completedAt: "asc" },
    select: {
      id: true,
      category: true,
      difficultyMode: true,
      playerAId: true,
      playerBId: true,
      playerATeamCode: true,
      playerBTeamCode: true,
      winnerTeamCode: true,
      completionReason: true,
      headline: true,
      completedAt: true,
    },
  });

  const matchIds = matches.map((m) => m.id);
  const deliveries =
    matchIds.length > 0
      ? await prisma.multiplayerDelivery.findMany({
          where: { matchId: { in: matchIds } },
          select: {
            matchId: true,
            superOverRound: true,
            inningsNumber: true,
            batterPlayerId: true,
            bowlerPlayerId: true,
            batterOutcome: true,
            bowlerOutcome: true,
            runs: true,
            isWicket: true,
          },
        })
      : [];

  const deliveriesByMatch = new Map<string, typeof deliveries>();
  for (const d of deliveries) {
    const list = deliveriesByMatch.get(d.matchId) ?? [];
    list.push(d);
    deliveriesByMatch.set(d.matchId, list);
  }

  let teamWins = 0;
  let oppWins = 0;
  let draws = 0;
  let teamSuperOverWins = 0;
  let oppSuperOverWins = 0;

  let teamCorrect = 0;
  let teamTotalAns = 0;
  let oppCorrect = 0;
  let oppTotalAns = 0;

  const teamNormalScores: number[] = [];
  const oppNormalScores: number[] = [];

  let teamCurrStreak = 0;
  let teamBestStreak = 0;
  let oppCurrStreak = 0;
  let oppBestStreak = 0;

  const catMap = new Map<
    string,
    { matches: number; teamWins: number; opponentWins: number; draws: number }
  >();

  const encounterList: HeadToHeadEncounter[] = [];

  for (const m of matches) {
    const teamIsA = m.playerATeamCode.toLowerCase() === teamCode;
    const teamPlayerId = teamIsA ? m.playerAId : m.playerBId;
    const oppPlayerId = teamIsA ? m.playerBId : m.playerAId;
    const winner = m.winnerTeamCode?.toLowerCase() ?? null;

    if (!winner) {
      draws += 1;
      teamCurrStreak = 0;
      oppCurrStreak = 0;
    } else if (winner === teamCode) {
      teamWins += 1;
      teamCurrStreak += 1;
      teamBestStreak = Math.max(teamBestStreak, teamCurrStreak);
      oppCurrStreak = 0;
    } else {
      oppWins += 1;
      oppCurrStreak += 1;
      oppBestStreak = Math.max(oppBestStreak, oppCurrStreak);
      teamCurrStreak = 0;
    }

    const catEntry = catMap.get(m.category) ?? {
      matches: 0,
      teamWins: 0,
      opponentWins: 0,
      draws: 0,
    };
    catEntry.matches += 1;
    if (!winner) catEntry.draws += 1;
    else if (winner === teamCode) catEntry.teamWins += 1;
    else catEntry.opponentWins += 1;
    catMap.set(m.category, catEntry);

    const matchDeliveries = deliveriesByMatch.get(m.id) ?? [];
    const hasSuperOver = matchDeliveries.some((d) => d.superOverRound > 0);
    if (hasSuperOver) {
      if (winner === teamCode) teamSuperOverWins += 1;
      else if (winner === opponentCode) oppSuperOverWins += 1;
    }

    // Aggregate normal innings (superOverRound === 0) and overall delivery accuracy
    const normalInn1 = { batterId: "", runs: 0, wickets: 0, balls: 0 };
    const normalInn2 = { batterId: "", runs: 0, wickets: 0, balls: 0 };

    for (const d of matchDeliveries) {
      const batterCorrect = d.batterOutcome.toLowerCase() === "correct";
      const bowlerCorrect = d.bowlerOutcome.toLowerCase() === "correct";

      if (d.batterPlayerId === teamPlayerId) {
        teamTotalAns += 1;
        if (batterCorrect) teamCorrect += 1;
      } else if (d.batterPlayerId === oppPlayerId) {
        oppTotalAns += 1;
        if (batterCorrect) oppCorrect += 1;
      }

      if (d.bowlerPlayerId === teamPlayerId) {
        teamTotalAns += 1;
        if (bowlerCorrect) teamCorrect += 1;
      } else if (d.bowlerPlayerId === oppPlayerId) {
        oppTotalAns += 1;
        if (bowlerCorrect) oppCorrect += 1;
      }

      if (d.superOverRound === 0) {
        const targetInn = d.inningsNumber === 1 ? normalInn1 : normalInn2;
        targetInn.batterId = d.batterPlayerId;
        targetInn.runs += d.runs;
        if (d.isWicket) targetInn.wickets += 1;
        targetInn.balls += 1;
      }
    }

    const isForfeit =
      m.completionReason === "intentional_leave" ||
      m.completionReason === "disconnect_timeout";

    const inn1Completed =
      normalInn1.balls > 0 &&
      (!isForfeit || normalInn1.balls >= 6 || normalInn1.wickets >= 2);
    const inn2Completed =
      normalInn2.balls > 0 &&
      (!isForfeit ||
        normalInn2.balls >= 6 ||
        normalInn2.wickets >= 2 ||
        normalInn2.runs > normalInn1.runs);

    if (inn1Completed) {
      if (normalInn1.batterId === teamPlayerId) {
        teamNormalScores.push(normalInn1.runs);
      } else if (normalInn1.batterId === oppPlayerId) {
        oppNormalScores.push(normalInn1.runs);
      }
    }
    if (inn2Completed) {
      if (normalInn2.batterId === teamPlayerId) {
        teamNormalScores.push(normalInn2.runs);
      } else if (normalInn2.batterId === oppPlayerId) {
        oppNormalScores.push(normalInn2.runs);
      }
    }

    let teamScoreStr: string | null = null;
    let oppScoreStr: string | null = null;
    if (normalInn1.balls > 0) {
      const s = `${normalInn1.runs}/${normalInn1.wickets}`;
      if (normalInn1.batterId === teamPlayerId) teamScoreStr = s;
      else oppScoreStr = s;
    }
    if (normalInn2.balls > 0) {
      const s = `${normalInn2.runs}/${normalInn2.wickets}`;
      if (normalInn2.batterId === teamPlayerId) teamScoreStr = s;
      else oppScoreStr = s;
    }

    encounterList.push({
      matchId: m.id,
      completedAt: m.completedAt.toISOString(),
      category: m.category,
      difficultyMode: m.difficultyMode,
      teamScore: teamScoreStr,
      opponentScore: oppScoreStr,
      winnerTeamCode: winner ? winner.toUpperCase() : null,
      isSuperOver: hasSuperOver,
      isForfeit,
      headline: sanitizeHeadline(m.headline),
    });
  }

  const totalEncounters = matches.length;

  const buildSideStats = (params: {
    meta: typeof teamMeta;
    code: string;
    wins: number;
    losses: number;
    draws: number;
    correct: number;
    totalAns: number;
    normalScores: number[];
    superOverWins: number;
    currStreak: number;
    bestStreak: number;
  }): HeadToHeadTeamStats => ({
    teamCode: params.code,
    shortName: params.meta.shortName.toUpperCase(),
    fullName: params.meta.fullName,
    logoPath: params.meta.logoPath,
    primaryColor: params.meta.primaryColor,
    wins: params.wins,
    losses: params.losses,
    draws: params.draws,
    winPercentage:
      totalEncounters > 0
        ? Math.round((params.wins / totalEncounters) * 100)
        : null,
    accuracy:
      params.totalAns > 0
        ? Math.round((params.correct / params.totalAns) * 100)
        : null,
    highestScore:
      params.normalScores.length > 0
        ? Math.max(...params.normalScores)
        : null,
    averageScore:
      params.normalScores.length > 0
        ? Number(
            (
              params.normalScores.reduce((a, b) => a + b, 0) /
              params.normalScores.length
            ).toFixed(1),
          )
        : null,
    superOverWins: params.superOverWins,
    currentStreak: params.currStreak,
    bestStreak: params.bestStreak,
  });

  const categoryBreakdown: HeadToHeadCategoryBreakdown[] = Array.from(
    catMap.entries(),
  )
    .map(([category, v]) => ({
      category,
      matches: v.matches,
      teamWins: v.teamWins,
      opponentWins: v.opponentWins,
      draws: v.draws,
    }))
    .sort((a, b) => {
      if (b.matches !== a.matches) return b.matches - a.matches;
      return a.category.localeCompare(b.category);
    });

  return {
    period: meta.period,
    periodType: meta.periodType,
    periodKey: meta.periodKey,
    displayName: meta.displayName,
    startsAtMs: meta.startsAtMs,
    endsAtMs: meta.endsAtMs,
    serverNowMs: now.getTime(),
    totalEncounters,
    draws,
    team: buildSideStats({
      meta: teamMeta,
      code: teamCode,
      wins: teamWins,
      losses: oppWins,
      draws,
      correct: teamCorrect,
      totalAns: teamTotalAns,
      normalScores: teamNormalScores,
      superOverWins: teamSuperOverWins,
      currStreak: teamCurrStreak,
      bestStreak: teamBestStreak,
    }),
    opponent: buildSideStats({
      meta: oppMeta,
      code: opponentCode,
      wins: oppWins,
      losses: teamWins,
      draws,
      correct: oppCorrect,
      totalAns: oppTotalAns,
      normalScores: oppNormalScores,
      superOverWins: oppSuperOverWins,
      currStreak: oppCurrStreak,
      bestStreak: oppBestStreak,
    }),
    categoryBreakdown,
    recentEncounters: encounterList.reverse().slice(0, 10),
  };
}
