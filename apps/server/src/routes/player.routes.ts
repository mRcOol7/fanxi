import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  getPlayerStatsController,
  selectTeamController,
  updatePreferencesController,
} from "../controllers/player.controller";
import { getHistoricalMatchSnapshot } from "../matchmaking/room.service";
import {
  requireAnonymousSession,
  requireCsrf,
} from "../middleware/auth.middleware";
import { createRateLimiter } from "../middleware/rate-limit.middleware";
import { AppError } from "../middleware/error.middleware";
import {
  getPlayerAnalytics,
  getPlayerMatchHistory,
} from "../rankings/history.service";

export const playerRouter = Router();

playerRouter.use(requireAnonymousSession);

playerRouter.get("/stats", getPlayerStatsController);
playerRouter.post("/team", requireCsrf, selectTeamController);
playerRouter.patch("/preferences", requireCsrf, updatePreferencesController);

const historyAnalyticsLimiter = createRateLimiter({
  prefix: "player:history",
  maxRequests: 60,
  windowSeconds: 60,
  keyMode: "session",
  message: "Too many history requests.",
});

const historyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  matchType: z.enum(["all", "ranked", "friendly", "rematch"]).default("all"),
  outcome: z.enum(["all", "win", "loss", "draw"]).default("all"),
  category: z.string().default("all"),
});

playerRouter.get(
  "/history",
  historyAnalyticsLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.setHeader("Cache-Control", "private, no-store");
      const parsed = historyQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError("Invalid match history filters.", 400);
      }
      const data = await getPlayerMatchHistory(
        req.playerContext!.playerId,
        parsed.data,
      );
      res.status(200).json(data);
    } catch (error) {
      next(error);
    }
  },
);

const analyticsQuerySchema = z.object({
  category: z.string().default("Mixed"),
  range: z.enum(["10", "25", "50", "all"]).default("25"),
});

playerRouter.get(
  "/analytics",
  historyAnalyticsLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.setHeader("Cache-Control", "private, no-store");
      const parsed = analyticsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError("Invalid analytics query.", 400);
      }
      const data = await getPlayerAnalytics(
        req.playerContext!.playerId,
        parsed.data,
      );
      res.status(200).json(data);
    } catch (error) {
      next(error);
    }
  },
);

playerRouter.get(
  "/history/:matchId",
  historyAnalyticsLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.setHeader("Cache-Control", "private, no-store");
      const matchId = String(req.params.matchId ?? "").trim();
      if (!matchId) {
        throw new AppError("Invalid match identifier.", 400);
      }
      try {
        const snapshot = await getHistoricalMatchSnapshot(
          matchId,
          req.playerContext!.playerId,
        );
        if (!snapshot) {
          throw new AppError("Match record not found.", 404);
        }
        res.status(200).json({ match: snapshot });
      } catch (err) {
        if (
          err instanceof Error &&
          err.message.includes("not a participant")
        ) {
          throw new AppError("You are not authorized to view this match.", 403);
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  },
);
