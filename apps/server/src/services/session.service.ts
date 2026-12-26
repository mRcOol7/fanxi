import type {
  AnonymousSessionResponse,
  PublicPlayerPreferences,
  PublicPlayerStats,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { env } from "../config/env";
import { generateCsrfToken, generateSessionToken, hashToken } from "../utils/crypto";
import { getCurrentSeasonId } from "../utils/season";
import { buildCategoryPlayerStats } from "../rankings/rating.service";

function getRollingExpiry(): Date {
  return new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export interface HydratedPlayerContext {
  playerId: string;
  sessionId: string;
  rawToken: string;
  csrfToken: string;
  stats: PublicPlayerStats;
  preferences: PublicPlayerPreferences;
}

function formatPreferences(
  prefs: {
    category: string;
    difficulty: string;
    soundEnabled: boolean;
    language: string;
    tutorialCompleted: boolean;
  } | null,
): PublicPlayerPreferences {
  return {
    category: prefs?.category ?? "Mixed",
    difficulty: prefs?.difficulty ?? "Standard",
    soundEnabled: prefs?.soundEnabled ?? true,
    language: prefs?.language ?? "en",
    tutorialCompleted: prefs?.tutorialCompleted ?? false,
  };
}

export async function findValidSession(rawToken: string): Promise<HydratedPlayerContext | null> {
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const seasonId = getCurrentSeasonId();
  const now = new Date();

  const session = await prisma.playerSession.findUnique({
    where: { tokenHash },
    include: {
      player: {
        include: {
          selectedTeam: {
            select: { code: true, fullName: true },
          },
          preferences: true,
          memberships: {
            where: { seasonId },
            take: 1,
          },
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= now) {
    return null;
  }

  // Rolling expiration update
  const nextExpiry = getRollingExpiry();
  await prisma.$transaction([
    prisma.playerSession.update({
      where: { id: session.id },
      data: { lastSeenAt: now, expiresAt: nextExpiry },
    }),
    prisma.anonymousPlayer.update({
      where: { id: session.playerId },
      data: { lastActiveAt: now },
    }),
  ]);

  const preferences = formatPreferences(session.player.preferences);
  const stats = await buildCategoryPlayerStats({
    playerId: session.playerId,
    category: preferences.category,
    selectedTeamCode: session.player.selectedTeam?.code ?? null,
    selectedTeamName: session.player.selectedTeam?.fullName ?? null,
    teamLockedForSeason: Boolean(session.player.memberships[0]?.rankedLockedAt),
    seasonId,
  });

  return {
    playerId: session.playerId,
    sessionId: session.id,
    rawToken,
    csrfToken: generateCsrfToken(rawToken),
    stats,
    preferences,
  };
}

export async function createAnonymousSession(): Promise<HydratedPlayerContext> {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const seasonId = getCurrentSeasonId();
  const expiresAt = getRollingExpiry();

  const created = await prisma.$transaction(async (tx) => {
    const player = await tx.anonymousPlayer.create({
      data: {
        rating: 1200,
        preferences: {
          create: {
            category: "Mixed",
            difficulty: "Standard",
            soundEnabled: true,
            language: "en",
          },
        },
      },
      include: {
        selectedTeam: {
          select: { code: true, fullName: true },
        },
        preferences: true,
      },
    });

    const session = await tx.playerSession.create({
      data: {
        playerId: player.id,
        tokenHash,
        expiresAt,
      },
    });

    return { player, session };
  });

  const preferences = formatPreferences(created.player.preferences);
  const stats = await buildCategoryPlayerStats({
    playerId: created.player.id,
    category: preferences.category,
    selectedTeamCode: created.player.selectedTeam?.code ?? null,
    selectedTeamName: created.player.selectedTeam?.fullName ?? null,
    teamLockedForSeason: false,
    seasonId,
  });

  return {
    playerId: created.player.id,
    sessionId: created.session.id,
    rawToken,
    csrfToken: generateCsrfToken(rawToken),
    stats,
    preferences,
  };
}

export function toSessionResponse(ctx: HydratedPlayerContext): AnonymousSessionResponse {
  return {
    authenticated: true,
    csrfToken: ctx.csrfToken,
    stats: ctx.stats,
    preferences: ctx.preferences,
  };
}
