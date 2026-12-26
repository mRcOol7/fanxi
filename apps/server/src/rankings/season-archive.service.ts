import { Prisma } from "@prisma/client";
import type {
  ChampionshipRecordRow,
  HallOfFameResponse,
  MultiplayerCompletionReason,
  PaginatedSeasonsResponse,
  SeasonArchiveDetailResponse,
  SeasonArchiveSummary,
  SeasonChampionSummary,
  SeasonStandingRow,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { AppError } from "../middleware/error.middleware";
import { getSeasonBounds, getSeasonBoundsForId } from "../utils/season";
import {
  TEAM_DEFAULT_RATING,
  TEAM_QUALIFICATION_THRESHOLDS,
} from "./team-elo";
import { settleTeamRatings } from "./team-rating.service";

const seasonLocks = new Map<string, Promise<unknown>>();

async function withSeasonLock<T>(
  seasonId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const prev = seasonLocks.get(seasonId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  seasonLocks.set(
    seasonId,
    next.catch(() => {}),
  );
  return next;
}

async function resolvePendingMatchesForWindow(
  startsAt: Date,
  endsAt: Date,
): Promise<void> {
  const pendingMatches = await prisma.multiplayerMatch.findMany({
    where: {
      matchType: "random",
      rankedEligible: true,
      teamContributionStatus: null,
      completedAt: {
        gte: startsAt,
        lt: endsAt,
      },
    },
    include: {
      deliveries: {
        select: {
          batterPlayerId: true,
          bowlerPlayerId: true,
          batterOutcome: true,
          bowlerOutcome: true,
        },
      },
    },
  });

  for (const m of pendingMatches) {
    let correctA = 0;
    let incorrectA = 0;
    let timeoutsA = 0;
    let correctB = 0;
    let incorrectB = 0;
    let timeoutsB = 0;

    for (const d of m.deliveries) {
      const bOut = d.batterOutcome.toLowerCase();
      const wOut = d.bowlerOutcome.toLowerCase();

      if (d.batterPlayerId === m.playerAId) {
        if (bOut === "correct") correctA += 1;
        else if (bOut === "timeout") timeoutsA += 1;
        else incorrectA += 1;
      } else if (d.batterPlayerId === m.playerBId) {
        if (bOut === "correct") correctB += 1;
        else if (bOut === "timeout") timeoutsB += 1;
        else incorrectB += 1;
      }

      if (d.bowlerPlayerId === m.playerAId) {
        if (wOut === "correct") correctA += 1;
        else if (wOut === "timeout") timeoutsA += 1;
        else incorrectA += 1;
      } else if (d.bowlerPlayerId === m.playerBId) {
        if (wOut === "correct") correctB += 1;
        else if (wOut === "timeout") timeoutsB += 1;
        else incorrectB += 1;
      }
    }

    const winnerRole: "A" | "B" | null =
      m.winnerPlayerId === m.playerAId
        ? "A"
        : m.winnerPlayerId === m.playerBId
          ? "B"
          : null;

    await settleTeamRatings({
      matchId: m.id,
      matchType: "random",
      friendOrigin: false,
      rankedEligible: m.rankedEligible,
      completionReason: m.completionReason as MultiplayerCompletionReason,
      completedAt: m.completedAt,
      playerAId: m.playerAId,
      playerBId: m.playerBId,
      playerATeamCode: m.playerATeamCode,
      playerBTeamCode: m.playerBTeamCode,
      winnerRole,
      statsA: {
        correctAnswers: correctA,
        incorrectAnswers: incorrectA,
        timeouts: timeoutsA,
      },
      statsB: {
        correctAnswers: correctB,
        incorrectAnswers: incorrectB,
        timeouts: timeoutsB,
      },
    });
  }
}

export async function finalizeSeason(
  seasonId: string,
  options?: { qualificationThreshold?: number; now?: Date },
) {
  const bounds = getSeasonBoundsForId(seasonId);
  if (!bounds) {
    throw new AppError("Invalid season identifier. Expected YYYY-MM.", 400);
  }

  const now = options?.now ?? new Date();
  if (bounds.endsAtMs > now.getTime()) {
    throw new AppError(
      `Season ${seasonId} has not ended yet and cannot be finalized.`,
      400,
    );
  }

  const threshold =
    options?.qualificationThreshold ?? TEAM_QUALIFICATION_THRESHOLDS.SEASON;

  return withSeasonLock(seasonId, async () => {
    const existing = await prisma.seasonArchive.findUnique({
      where: { seasonId },
      include: { standings: true },
    });
    if (existing) {
      return existing;
    }

    const startsAt = new Date(bounds.startsAtMs);
    const endsAt = new Date(bounds.endsAtMs);

    await resolvePendingMatchesForWindow(startsAt, endsAt);

    try {
      return await prisma.$transaction(async (tx) => {
        const doubleCheck = await tx.seasonArchive.findUnique({
          where: { seasonId },
          include: { standings: true },
        });
        if (doubleCheck) {
          return doubleCheck;
        }

        const [teams, periodRows, uniqueMatches] = await Promise.all([
          tx.team.findMany({
            where: { isActive: true },
            orderBy: { code: "asc" },
          }),
          tx.teamRatingPeriod.findMany({
            where: { periodType: "SEASON", periodKey: seasonId },
          }),
          tx.teamRatingHistory.groupBy({
            by: ["matchId"],
            where: { periodType: "SEASON", periodKey: seasonId },
          }),
        ]);

        const periodMap = new Map(
          periodRows.map((r) => [r.teamCode.toLowerCase(), r]),
        );

        const base = teams.map((t) => {
          const code = t.code.toLowerCase();
          const row = periodMap.get(code);
          const matchesPlayed = row?.matchesPlayed ?? 0;
          const wins = row?.wins ?? 0;
          const losses = row?.losses ?? 0;
          const draws = row?.draws ?? 0;
          const rawRating = row?.rawRating ?? TEAM_DEFAULT_RATING;
          const adjustedRating = row?.adjustedRating ?? TEAM_DEFAULT_RATING;
          const roundedRating = Math.round(adjustedRating);
          const winPercentage =
            matchesPlayed > 0
              ? Math.round((wins / matchesPlayed) * 100)
              : null;
          const accuracy =
            row?.accuracy !== null && row?.accuracy !== undefined
              ? Math.round(row.accuracy)
              : null;
          const qualificationStatus: "qualified" | "provisional" | "unranked" =
            matchesPlayed >= threshold
              ? "qualified"
              : matchesPlayed > 0
                ? "provisional"
                : "unranked";

          return {
            teamCode: code,
            finalRank: null as number | null,
            award: null as "champion" | "runner_up" | "third_place" | null,
            qualificationStatus,
            rawRating,
            adjustedRating,
            roundedRating,
            matchesPlayed,
            wins,
            losses,
            draws,
            winPercentage,
            accuracy,
            currentStreak: row?.currentStreak ?? 0,
            bestStreak: row?.bestStreak ?? 0,
          };
        });

        const qualified = base
          .filter((b) => b.qualificationStatus === "qualified")
          .sort((a, b) => {
            if (b.adjustedRating !== a.adjustedRating) {
              return b.adjustedRating - a.adjustedRating;
            }
            return a.teamCode.localeCompare(b.teamCode);
          });

        let currentRank = 1;
        for (let i = 0; i < qualified.length; i++) {
          if (
            i > 0 &&
            qualified[i]!.adjustedRating < qualified[i - 1]!.adjustedRating
          ) {
            currentRank = i + 1;
          }
          qualified[i]!.finalRank = currentRank;
          qualified[i]!.award =
            currentRank === 1
              ? "champion"
              : currentRank === 2
                ? "runner_up"
                : currentRank === 3
                  ? "third_place"
                  : null;
        }

        const provisional = base
          .filter((b) => b.qualificationStatus === "provisional")
          .sort((a, b) => {
            if (b.matchesPlayed !== a.matchesPlayed) {
              return b.matchesPlayed - a.matchesPlayed;
            }
            if (b.adjustedRating !== a.adjustedRating) {
              return b.adjustedRating - a.adjustedRating;
            }
            return a.teamCode.localeCompare(b.teamCode);
          });

        const unranked = base
          .filter((b) => b.qualificationStatus === "unranked")
          .sort((a, b) => a.teamCode.localeCompare(b.teamCode));

        const orderedStandings = [...qualified, ...provisional, ...unranked];

        return tx.seasonArchive.create({
          data: {
            seasonId,
            displayName: bounds.displayName,
            startsAt,
            endsAt,
            qualificationThreshold: threshold,
            totalMatches: uniqueMatches.length,
            hasChampion: qualified.length > 0,
            standings: {
              create: orderedStandings,
            },
          },
          include: { standings: true },
        });
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const existingAfterRace = await prisma.seasonArchive.findUnique({
          where: { seasonId },
          include: { standings: true },
        });
        if (existingAfterRace) return existingAfterRace;
      }
      throw err;
    }
  });
}

export async function finalizeCompletedSeasons(
  now: Date = new Date(),
): Promise<string[]> {
  const currentSeason = getSeasonBounds(now);
  const [periodSeasons, archivedSeasons] = await Promise.all([
    prisma.teamRatingPeriod.findMany({
      where: {
        periodType: "SEASON",
        periodKey: { lt: currentSeason.periodKey },
      },
      distinct: ["periodKey"],
      select: { periodKey: true },
    }),
    prisma.seasonArchive.findMany({
      select: { seasonId: true },
    }),
  ]);

  const archivedSet = new Set(archivedSeasons.map((a) => a.seasonId));
  const finalized: string[] = [];

  for (const row of periodSeasons) {
    if (!archivedSet.has(row.periodKey)) {
      const bounds = getSeasonBoundsForId(row.periodKey);
      if (bounds && bounds.endsAtMs <= now.getTime()) {
        await finalizeSeason(row.periodKey, { now });
        finalized.push(row.periodKey);
      }
    }
  }

  return finalized;
}

function mapArchiveToSummary(
  archive: {
    seasonId: string;
    displayName: string;
    startsAt: Date;
    endsAt: Date;
    qualificationThreshold: number;
    totalMatches: number;
    hasChampion: boolean;
    finalizedAt: Date;
    standings: Array<{
      teamCode: string;
      finalRank: number | null;
      award: string | null;
      roundedRating: number;
      adjustedRating: number;
      matchesPlayed: number;
      accuracy: number | null;
    }>;
  },
  teamMap: Map<
    string,
    { shortName: string; fullName: string; logoPath: string }
  >,
): SeasonArchiveSummary {
  const champions: SeasonChampionSummary[] = archive.standings
    .filter((s) => s.award === "champion")
    .sort((a, b) => a.teamCode.localeCompare(b.teamCode))
    .map((s) => {
      const meta = teamMap.get(s.teamCode.toLowerCase());
      return {
        teamCode: s.teamCode.toLowerCase(),
        shortName: (meta?.shortName ?? s.teamCode).toUpperCase(),
        fullName: meta?.fullName ?? s.teamCode.toUpperCase(),
        logoPath: meta?.logoPath ?? `/assets/teams/${s.teamCode}.png`,
        finalRank: s.finalRank ?? 1,
        roundedRating: s.roundedRating,
        adjustedRating: s.adjustedRating,
        matchesPlayed: s.matchesPlayed,
        accuracy: s.accuracy,
      };
    });

  return {
    seasonId: archive.seasonId,
    displayName: archive.displayName,
    startsAt: archive.startsAt.toISOString(),
    endsAt: archive.endsAt.toISOString(),
    qualificationThreshold: archive.qualificationThreshold,
    totalMatches: archive.totalMatches,
    hasChampion: archive.hasChampion,
    finalizedAt: archive.finalizedAt.toISOString(),
    champions,
  };
}

export async function getChampionshipRecords(): Promise<
  ChampionshipRecordRow[]
> {
  const [teams, standings] = await Promise.all([
    prisma.team.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
    }),
    prisma.seasonTeamStanding.findMany({
      where: {
        qualificationStatus: "qualified",
      },
      select: {
        teamCode: true,
        award: true,
        roundedRating: true,
      },
    }),
  ]);

  const aggMap = new Map<
    string,
    {
      championships: number;
      runnerUps: number;
      thirdPlaceFinishes: number;
      bestFinalRating: number | null;
    }
  >();

  for (const s of standings) {
    const code = s.teamCode.toLowerCase();
    const cur = aggMap.get(code) ?? {
      championships: 0,
      runnerUps: 0,
      thirdPlaceFinishes: 0,
      bestFinalRating: null,
    };
    if (s.award === "champion") cur.championships += 1;
    else if (s.award === "runner_up") cur.runnerUps += 1;
    else if (s.award === "third_place") cur.thirdPlaceFinishes += 1;

    if (
      cur.bestFinalRating === null ||
      s.roundedRating > cur.bestFinalRating
    ) {
      cur.bestFinalRating = s.roundedRating;
    }
    aggMap.set(code, cur);
  }

  return teams
    .map((t) => {
      const code = t.code.toLowerCase();
      const s = aggMap.get(code) ?? {
        championships: 0,
        runnerUps: 0,
        thirdPlaceFinishes: 0,
        bestFinalRating: null,
      };
      return {
        teamCode: code,
        shortName: t.shortName.toUpperCase(),
        fullName: t.fullName,
        logoPath: t.logoPath,
        championships: s.championships,
        runnerUps: s.runnerUps,
        thirdPlaceFinishes: s.thirdPlaceFinishes,
        topThreeFinishes:
          s.championships + s.runnerUps + s.thirdPlaceFinishes,
        bestFinalRating: s.bestFinalRating,
      };
    })
    .sort((a, b) => {
      if (b.championships !== a.championships) {
        return b.championships - a.championships;
      }
      if (b.runnerUps !== a.runnerUps) return b.runnerUps - a.runnerUps;
      if (b.topThreeFinishes !== a.topThreeFinishes) {
        return b.topThreeFinishes - a.topThreeFinishes;
      }
      if ((b.bestFinalRating ?? 0) !== (a.bestFinalRating ?? 0)) {
        return (b.bestFinalRating ?? 0) - (a.bestFinalRating ?? 0);
      }
      return a.teamCode.localeCompare(b.teamCode);
    });
}

export async function getHallOfFameData(
  now: Date = new Date(),
): Promise<HallOfFameResponse> {
  await finalizeCompletedSeasons(now);
  const current = getSeasonBounds(now);

  const [teams, archives, championshipRecords] = await Promise.all([
    prisma.team.findMany({ where: { isActive: true } }),
    prisma.seasonArchive.findMany({
      orderBy: { endsAt: "desc" },
      include: { standings: true },
    }),
    getChampionshipRecords(),
  ]);

  const teamMap = new Map(
    teams.map((t) => [
      t.code.toLowerCase(),
      { shortName: t.shortName, fullName: t.fullName, logoPath: t.logoPath },
    ]),
  );

  return {
    currentSeason: {
      seasonId: current.periodKey,
      displayName: current.displayName,
      endsAtMs: current.endsAtMs,
      serverNowMs: now.getTime(),
      qualificationThreshold: TEAM_QUALIFICATION_THRESHOLDS.SEASON,
    },
    seasons: archives.map((a) => mapArchiveToSummary(a, teamMap)),
    championshipRecords,
  };
}

export async function getPaginatedSeasons(params: {
  page: number;
  limit: number;
  now?: Date;
}): Promise<PaginatedSeasonsResponse> {
  const now = params.now ?? new Date();
  await finalizeCompletedSeasons(now);

  const page = Math.max(1, params.page);
  const limit = Math.min(50, Math.max(1, params.limit));

  const [totalSeasons, teams, archives] = await Promise.all([
    prisma.seasonArchive.count(),
    prisma.team.findMany({ where: { isActive: true } }),
    prisma.seasonArchive.findMany({
      orderBy: { endsAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: { standings: true },
    }),
  ]);

  const teamMap = new Map(
    teams.map((t) => [
      t.code.toLowerCase(),
      { shortName: t.shortName, fullName: t.fullName, logoPath: t.logoPath },
    ]),
  );

  return {
    page,
    limit,
    totalSeasons,
    totalPages: Math.max(1, Math.ceil(totalSeasons / limit)),
    seasons: archives.map((a) => mapArchiveToSummary(a, teamMap)),
  };
}

export async function getSeasonArchiveDetail(
  seasonId: string,
  now: Date = new Date(),
): Promise<SeasonArchiveDetailResponse> {
  if (!getSeasonBoundsForId(seasonId)) {
    throw new AppError("Invalid season identifier. Expected YYYY-MM.", 400);
  }
  await finalizeCompletedSeasons(now);

  const [archive, allSeasonIds, teams] = await Promise.all([
    prisma.seasonArchive.findUnique({
      where: { seasonId },
      include: { standings: true },
    }),
    prisma.seasonArchive.findMany({
      orderBy: { endsAt: "asc" },
      select: { seasonId: true },
    }),
    prisma.team.findMany({ where: { isActive: true } }),
  ]);

  if (!archive) {
    throw new AppError("Archived season not found.", 404);
  }

  const teamMap = new Map(
    teams.map((t) => [
      t.code.toLowerCase(),
      { shortName: t.shortName, fullName: t.fullName, logoPath: t.logoPath },
    ]),
  );

  const idx = allSeasonIds.findIndex((s) => s.seasonId === seasonId);
  const previousSeasonId = idx > 0 ? allSeasonIds[idx - 1]!.seasonId : null;
  const nextSeasonId =
    idx >= 0 && idx < allSeasonIds.length - 1
      ? allSeasonIds[idx + 1]!.seasonId
      : null;

  const standings: SeasonStandingRow[] = archive.standings
    .map((s) => {
      const code = s.teamCode.toLowerCase();
      const meta = teamMap.get(code);
      return {
        teamCode: code,
        shortName: (meta?.shortName ?? code).toUpperCase(),
        fullName: meta?.fullName ?? code.toUpperCase(),
        logoPath: meta?.logoPath ?? `/assets/teams/${code}.png`,
        finalRank: s.finalRank,
        award: s.award as SeasonStandingRow["award"],
        qualificationStatus:
          s.qualificationStatus as SeasonStandingRow["qualificationStatus"],
        rawRating: s.rawRating,
        adjustedRating: s.adjustedRating,
        roundedRating: s.roundedRating,
        matchesPlayed: s.matchesPlayed,
        wins: s.wins,
        losses: s.losses,
        draws: s.draws,
        winPercentage: s.winPercentage,
        accuracy: s.accuracy,
        currentStreak: s.currentStreak,
        bestStreak: s.bestStreak,
      };
    })
    .sort((a, b) => {
      const rankOrder = (x: SeasonStandingRow) =>
        x.qualificationStatus === "qualified"
          ? 0
          : x.qualificationStatus === "provisional"
            ? 1
            : 2;
      const ra = rankOrder(a);
      const rb = rankOrder(b);
      if (ra !== rb) return ra - rb;
      if (a.finalRank !== null && b.finalRank !== null) {
        if (a.finalRank !== b.finalRank) return a.finalRank - b.finalRank;
      }
      if (ra === 1 && b.matchesPlayed !== a.matchesPlayed) {
        return b.matchesPlayed - a.matchesPlayed;
      }
      if (b.adjustedRating !== a.adjustedRating) {
        return b.adjustedRating - a.adjustedRating;
      }
      return a.teamCode.localeCompare(b.teamCode);
    });

  return {
    season: {
      seasonId: archive.seasonId,
      displayName: archive.displayName,
      startsAt: archive.startsAt.toISOString(),
      endsAt: archive.endsAt.toISOString(),
      qualificationThreshold: archive.qualificationThreshold,
      totalMatches: archive.totalMatches,
      hasChampion: archive.hasChampion,
      finalizedAt: archive.finalizedAt.toISOString(),
    },
    standings,
    previousSeasonId,
    nextSeasonId,
  };
}
