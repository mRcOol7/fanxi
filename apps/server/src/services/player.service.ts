import type { PublicPlayerPreferences, PublicPlayerStats } from "@fanxi/shared";
import { prisma } from "../config/database";
import { AppError } from "../middleware/error.middleware";
import { getCurrentSeasonId } from "../utils/season";
import { buildCategoryPlayerStats } from "../rankings/rating.service";
import { broadcastFanLeaderboardUpdated } from "../sockets";

export async function selectPlayerTeam(
  playerId: string,
  teamCode: string,
): Promise<PublicPlayerStats> {
  const normalizedCode = teamCode.trim().toLowerCase();
  const seasonId = getCurrentSeasonId();
  const now = new Date();

  const [team, existingMembership] = await Promise.all([
    prisma.team.findUnique({
      where: { code: normalizedCode },
    }),
    prisma.teamMembership.findUnique({
      where: {
        playerId_seasonId: {
          playerId,
          seasonId,
        },
      },
    }),
  ]);

  if (!team || !team.isActive) {
    throw new AppError("Invalid or inactive team code", 400);
  }

  if (existingMembership?.rankedLockedAt) {
    throw new AppError(
      "Your team is locked for this season after playing a ranked match.",
      409,
    );
  }

  const [, updatedPlayer] = await Promise.all([
    prisma.teamMembership.upsert({
      where: {
        playerId_seasonId: {
          playerId,
          seasonId,
        },
      },
      update: {
        teamId: team.id,
        selectedAt: now,
      },
      create: {
        playerId,
        teamId: team.id,
        seasonId,
        selectedAt: now,
        rankedLockedAt: null,
      },
    }),
    prisma.anonymousPlayer.update({
      where: { id: playerId },
      data: {
        selectedTeamId: team.id,
        lastActiveAt: now,
      },
      include: {
        selectedTeam: {
          select: { code: true, fullName: true },
        },
        preferences: {
          select: { category: true },
        },
      },
    }),
  ]);

  const stats = await buildCategoryPlayerStats({
    playerId,
    category: updatedPlayer.preferences?.category ?? "Mixed",
    selectedTeamCode: updatedPlayer.selectedTeam?.code ?? null,
    selectedTeamName: updatedPlayer.selectedTeam?.fullName ?? null,
    teamLockedForSeason: false,
    seasonId,
  });

  broadcastFanLeaderboardUpdated({
    teamCodes: [
      ...(updatedPlayer.selectedTeam?.code
        ? [updatedPlayer.selectedTeam.code.toLowerCase()]
        : []),
    ],
    updatedAtMs: Date.now(),
  });

  return stats;
}

export async function updatePlayerPreferences(
  playerId: string,
  input: {
    category?: string;
    difficulty?: string;
    soundEnabled?: boolean;
    language?: string;
    tutorialCompleted?: boolean;
  },
): Promise<PublicPlayerPreferences> {
  const updated = await prisma.playerPreferences.upsert({
    where: { playerId },
    update: {
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
      ...(input.soundEnabled !== undefined ? { soundEnabled: input.soundEnabled } : {}),
      ...(input.language !== undefined ? { language: input.language } : {}),
      ...(input.tutorialCompleted !== undefined
        ? { tutorialCompleted: input.tutorialCompleted }
        : {}),
    },
    create: {
      playerId,
      category: input.category ?? "Mixed",
      difficulty: input.difficulty ?? "Standard",
      soundEnabled: input.soundEnabled ?? true,
      language: input.language ?? "en",
      tutorialCompleted: input.tutorialCompleted ?? false,
    },
  });

  return {
    category: updated.category,
    difficulty: updated.difficulty,
    soundEnabled: updated.soundEnabled,
    language: updated.language,
    tutorialCompleted: updated.tutorialCompleted,
  };
}
