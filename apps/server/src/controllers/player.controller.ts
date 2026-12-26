import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";
import {
  selectPlayerTeam,
  updatePlayerPreferences,
} from "../services/player.service";
import { updatePresenceTeam } from "../services/presence.service";
import { broadcastPresence } from "../sockets";

const ALLOWED_CATEGORIES = [
  "Mixed",
  "General Knowledge",
  "Indian GK",
  "Mathematics",
  "Science",
  "Geography",
  "History",
  "Technology",
  "Reasoning",
  "Entertainment",
  "Sports",
  "Cricket",
  "IPL",
] as const;

const selectTeamSchema = z.object({
  teamCode: z.string().trim().min(2).max(10),
});

const updatePreferencesSchema = z.object({
  category: z.enum(ALLOWED_CATEGORIES).optional(),
  difficulty: z.enum(["Standard", "Advanced"]).optional(),
  soundEnabled: z.boolean().optional(),
  language: z.enum(["en", "hi"]).optional(),
  tutorialCompleted: z.boolean().optional(),
});

export async function selectTeamController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = selectTeamSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Invalid team selection payload", 400);
    }

    const stats = await selectPlayerTeam(
      req.playerContext!.playerId,
      parsed.data.teamCode,
    );
    try {
      const snapshot = await updatePresenceTeam(
        req.playerContext!.playerId,
        stats.selectedTeamCode,
      );
      broadcastPresence(snapshot);
    } catch {
      // Non-fatal if Redis is unavailable
    }
    res.status(200).json({ stats });
  } catch (error) {
    next(error);
  }
}

import { buildCategoryPlayerStats } from "../rankings/rating.service";

export async function getPlayerStatsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const requestedCategory =
      typeof req.query.category === "string" && req.query.category.trim().length > 0
        ? req.query.category.trim()
        : null;

    if (requestedCategory && requestedCategory !== req.playerContext!.stats.category) {
      const ctx = req.playerContext!;
      const stats = await buildCategoryPlayerStats({
        playerId: ctx.playerId,
        category: requestedCategory,
        selectedTeamCode: ctx.stats.selectedTeamCode,
        selectedTeamName: ctx.stats.selectedTeamName,
        teamLockedForSeason: ctx.stats.teamLockedForSeason,
        seasonId: ctx.stats.seasonId,
      });
      res.status(200).json({ stats });
      return;
    }

    res.status(200).json({ stats: req.playerContext!.stats });
  } catch (error) {
    next(error);
  }
}

export async function updatePreferencesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = updatePreferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Invalid preferences payload", 400);
    }

    const preferences = await updatePlayerPreferences(
      req.playerContext!.playerId,
      parsed.data,
    );
    res.status(200).json({ preferences });
  } catch (error) {
    next(error);
  }
}
