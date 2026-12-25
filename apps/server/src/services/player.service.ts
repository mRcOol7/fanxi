import type { PublicPlayerPreferences, PublicPlayerStats } from "@fanxi/shared";
import { prisma } from "../config/database";
import { AppError } from "../middleware/error.middleware";
import { getCurrentSeasonId } from "../utils/season";

export async function selectPlayerTeam(
  playerId: string,
  teamCode: string,
): Promise<PublicPlayerStats> {
  const normalizedCode = teamCode.trim().toLowerCase();
  const team = await prisma.team.findUnique({
    where: { code: normalizedCode },
  });

  if (!team || !team.isActive) {
    throw new AppError("Invalid or inactive team code", 400);
  }

  const seasonId = getCurrentSeasonId();
  const now = new Date();

  const existingMembership = await prisma.teamMembership.findUnique({
    where: {
      playerId_seasonId: {
        playerId,
        seasonId,
      },
    },
  });

  if (existingMembership?.rankedLockedAt) {
    throw new AppError(
      "Your team is locked for this season after playing a ranked match.",
      409,
    );
  }

  const updatedPlayer = await prisma.$transaction(async (tx) => {
    await tx.teamMembership.upsert({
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
    });

    return tx.anonymousPlayer.update({
      where: { id: playerId },
      data: {
        selectedTeamId: team.id,
        lastActiveAt: now,
      },
      include: {
        selectedTeam: {
          select: { code: true, fullName: true },
        },
      },
    });
  });

  const accuracy =
    updatedPlayer.questionsAnswered > 0
      ? Math.round((updatedPlayer.questionsCorrect / updatedPlayer.questionsAnswered) * 100)
      : null;

  return {
    selectedTeamCode: updatedPlayer.selectedTeam?.code ?? null,
    selectedTeamName: updatedPlayer.selectedTeam?.fullName ?? null,
    rating: updatedPlayer.rating,
    matchesPlayed: updatedPlayer.matchesPlayed,
    wins: updatedPlayer.wins,
    losses: updatedPlayer.losses,
    draws: updatedPlayer.draws,
    accuracy,
    teamLockedForSeason: false,
    seasonId,
  };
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
