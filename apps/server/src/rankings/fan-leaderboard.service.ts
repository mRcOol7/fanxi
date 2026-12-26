import {
  getRatingLevel,
  QUIZ_CATEGORIES,
  type TeamFanLeaderboardEntry,
  type TeamFanLeaderboardResponse,
  type TeamFanLeaderboardViewer,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { AppError } from "../middleware/error.middleware";
import { DEFAULT_CATEGORY_RATING } from "./elo";

export const FAN_QUALIFICATION_MIN_MATCHES = 10;
export const FAN_LEADERBOARD_TOP_LIMIT = 100;

export function formatFanLabel(
  teamShortName: string | null | undefined,
  fanNumber: number,
): string {
  return teamShortName
    ? `${teamShortName.toUpperCase()} Fan #${fanNumber}`
    : `Fan #${fanNumber}`;
}

export function normalizeCategoryParam(raw?: string): string {
  const value = (raw ?? "Mixed").trim();
  const matched = QUIZ_CATEGORIES.find(
    (c) => c.toLowerCase() === value.toLowerCase(),
  );
  if (!matched) {
    throw new AppError("Invalid quiz category.", 400);
  }
  return matched;
}

export async function getViewerTeamRank(params: {
  playerId: string;
  teamCode: string | null;
  category: string;
}): Promise<number | null> {
  if (!params.teamCode) return null;
  const team = await prisma.team.findUnique({
    where: { code: params.teamCode.toLowerCase() },
    select: { id: true },
  });
  if (!team) return null;

  const qualifiedRows = await prisma.playerCategoryRating.findMany({
    where: {
      category: params.category,
      matchesPlayed: { gte: FAN_QUALIFICATION_MIN_MATCHES },
      player: { selectedTeamId: team.id },
    },
    select: {
      playerId: true,
      rating: true,
      matchesPlayed: true,
      player: { select: { fanNumber: true } },
    },
    orderBy: [
      { rating: "desc" },
      { matchesPlayed: "desc" },
      { player: { fanNumber: "asc" } },
    ],
  });

  let currentRank = 1;
  for (let i = 0; i < qualifiedRows.length; i++) {
    if (i > 0 && qualifiedRows[i]!.rating < qualifiedRows[i - 1]!.rating) {
      currentRank = i + 1;
    }
    if (qualifiedRows[i]!.playerId === params.playerId) {
      return currentRank;
    }
  }
  return null;
}

export async function getTeamFanLeaderboard(params: {
  teamCode: string;
  category: string;
  viewerPlayerId?: string | null;
}): Promise<TeamFanLeaderboardResponse> {
  const normalizedCode = params.teamCode.trim().toLowerCase();
  const category = normalizeCategoryParam(params.category);

  const team = await prisma.team.findUnique({
    where: { code: normalizedCode },
  });
  if (!team || !team.isActive) {
    throw new AppError("Invalid or inactive IPL team.", 404);
  }

  const qualifiedRows = await prisma.playerCategoryRating.findMany({
    where: {
      category,
      matchesPlayed: { gte: FAN_QUALIFICATION_MIN_MATCHES },
      player: { selectedTeamId: team.id },
    },
    include: {
      player: {
        select: {
          id: true,
          fanNumber: true,
        },
      },
    },
    orderBy: [
      { rating: "desc" },
      { matchesPlayed: "desc" },
      { player: { fanNumber: "asc" } },
    ],
  });

  let currentRank = 1;
  const rankedAll: Array<TeamFanLeaderboardEntry & { _playerId: string }> =
    qualifiedRows.map((row, idx) => {
      if (idx > 0 && row.rating < qualifiedRows[idx - 1]!.rating) {
        currentRank = idx + 1;
      }
      const totalAns =
        row.correctAnswers + row.incorrectAnswers + row.timeouts;
      const accuracy =
        totalAns > 0 ? Math.round((row.correctAnswers / totalAns) * 100) : null;
      const winPercentage =
        row.matchesPlayed > 0
          ? Math.round((row.wins / row.matchesPlayed) * 100)
          : null;

      return {
        _playerId: row.player.id,
        rank: currentRank,
        fanNumber: row.player.fanNumber,
        fanLabel: formatFanLabel(team.shortName, row.player.fanNumber),
        rating: row.rating,
        level: getRatingLevel(row.rating),
        matchesPlayed: row.matchesPlayed,
        wins: row.wins,
        losses: row.losses,
        draws: row.draws,
        winPercentage,
        accuracy,
        isYou: Boolean(
          params.viewerPlayerId && row.player.id === params.viewerPlayerId,
        ),
      };
    });

  const top100: TeamFanLeaderboardEntry[] = rankedAll
    .slice(0, FAN_LEADERBOARD_TOP_LIMIT)
    .map(({ _playerId: _ignored, ...entry }) => entry);

  let viewer: TeamFanLeaderboardViewer | null = null;
  if (params.viewerPlayerId) {
    const [viewerPlayer, viewerCat] = await Promise.all([
      prisma.anonymousPlayer.findUnique({
        where: { id: params.viewerPlayerId },
        select: {
          fanNumber: true,
          selectedTeamId: true,
          selectedTeam: { select: { shortName: true } },
        },
      }),
      prisma.playerCategoryRating.findUnique({
        where: {
          playerId_category: {
            playerId: params.viewerPlayerId,
            category,
          },
        },
      }),
    ]);

    if (viewerPlayer) {
      const isMemberOfTeam = viewerPlayer.selectedTeamId === team.id;
      const matchesPlayed = viewerCat?.matchesPlayed ?? 0;
      const rating = viewerCat?.rating ?? DEFAULT_CATEGORY_RATING;
      const wins = viewerCat?.wins ?? 0;
      const losses = viewerCat?.losses ?? 0;
      const draws = viewerCat?.draws ?? 0;
      const totalAns =
        (viewerCat?.correctAnswers ?? 0) +
        (viewerCat?.incorrectAnswers ?? 0) +
        (viewerCat?.timeouts ?? 0);
      const accuracy =
        totalAns > 0
          ? Math.round(((viewerCat?.correctAnswers ?? 0) / totalAns) * 100)
          : null;
      const winPercentage =
        matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : null;

      const rankedMatch = rankedAll.find(
        (r) => r._playerId === params.viewerPlayerId,
      );
      const qualified =
        isMemberOfTeam && matchesPlayed >= FAN_QUALIFICATION_MIN_MATCHES;
      const inTop100 = Boolean(
        rankedMatch && top100.some((t) => t.fanNumber === rankedMatch.fanNumber),
      );

      viewer = {
        fanNumber: viewerPlayer.fanNumber,
        fanLabel: formatFanLabel(
          viewerPlayer.selectedTeam?.shortName ?? null,
          viewerPlayer.fanNumber,
        ),
        isMemberOfTeam,
        qualified,
        rank: rankedMatch ? rankedMatch.rank : null,
        inTop100,
        rating,
        level: getRatingLevel(rating),
        matchesPlayed,
        matchesRemaining: Math.max(
          0,
          FAN_QUALIFICATION_MIN_MATCHES - matchesPlayed,
        ),
        wins,
        losses,
        draws,
        winPercentage,
        accuracy,
      };
    }
  }

  return {
    team: {
      code: team.code,
      shortName: team.shortName.toUpperCase(),
      fullName: team.fullName,
      logoPath: team.logoPath,
      primaryColor: team.primaryColor,
    },
    category,
    minMatchesRequired: FAN_QUALIFICATION_MIN_MATCHES,
    totalQualifiedFans: rankedAll.length,
    serverNowMs: Date.now(),
    fans: top100,
    viewer,
  };
}
