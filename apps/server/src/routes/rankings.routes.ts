import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";
import { createRateLimiter } from "../middleware/rate-limit.middleware";
import { getTeamFanLeaderboard } from "../rankings/fan-leaderboard.service";
import {
  getTeamHeadToHead,
  getTeamRivalsList,
} from "../rankings/rivalry.service";
import {
  getChampionshipRecords,
  getHallOfFameData,
  getPaginatedSeasons,
  getSeasonArchiveDetail,
} from "../rankings/season-archive.service";
import { getTeamLeaderboard } from "../rankings/team-leaderboard.service";
import { findValidSession } from "../services/session.service";
import { parseCookies, SESSION_COOKIE_NAME } from "../utils/cookies";

export const rankingsRouter = Router();

const publicLeaderboardLimiter = createRateLimiter({
  prefix: "rankings:public",
  maxRequests: 120,
  windowSeconds: 60,
  keyMode: "ip",
  message: "Too many leaderboard requests.",
});

rankingsRouter.use(publicLeaderboardLimiter);

const periodSchema = z.enum(["season", "week", "all-time"]).default("season");

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

rankingsRouter.get(
  "/teams",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = periodSchema.safeParse(req.query.period ?? "season");
      if (!parsed.success) {
        throw new AppError(
          "Invalid period. Expected season, week, or all-time.",
          400,
        );
      }

      const leaderboard = await getTeamLeaderboard(parsed.data);
      res.status(200).json(leaderboard);
    } catch (error) {
      next(error);
    }
  },
);

rankingsRouter.get(
  "/teams/:teamCode/fans",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Vary", "Cookie");

      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      const session = rawToken ? await findValidSession(rawToken) : null;

      const teamCode = String(req.params.teamCode ?? "");
      const category =
        typeof req.query.category === "string" ? req.query.category : "Mixed";

      const result = await getTeamFanLeaderboard({
        teamCode,
        category,
        viewerPlayerId: session?.playerId ?? null,
      });

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
);

rankingsRouter.get(
  "/teams/:teamCode/rivals",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = periodSchema.safeParse(req.query.period ?? "season");
      if (!parsed.success) {
        throw new AppError(
          "Invalid period. Expected season, week, or all-time.",
          400,
        );
      }
      const result = await getTeamRivalsList(
        String(req.params.teamCode ?? ""),
        parsed.data,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
);

rankingsRouter.get(
  "/teams/:teamCode/vs/:opponentCode",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = periodSchema.safeParse(req.query.period ?? "season");
      if (!parsed.success) {
        throw new AppError(
          "Invalid period. Expected season, week, or all-time.",
          400,
        );
      }
      const result = await getTeamHeadToHead(
        String(req.params.teamCode ?? ""),
        String(req.params.opponentCode ?? ""),
        parsed.data,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
);

rankingsRouter.get(
  "/hall-of-fame",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await getHallOfFameData();
      res.status(200).json(data);
    } catch (error) {
      next(error);
    }
  },
);

rankingsRouter.get(
  "/seasons",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = paginationSchema.safeParse({
        page: req.query.page ?? 1,
        limit: req.query.limit ?? 12,
      });
      if (!parsed.success) {
        throw new AppError("Invalid pagination parameters.", 400);
      }
      const data = await getPaginatedSeasons(parsed.data);
      res.status(200).json(data);
    } catch (error) {
      next(error);
    }
  },
);

rankingsRouter.get(
  "/seasons/:seasonId",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const seasonId = String(req.params.seasonId ?? "");
      const data = await getSeasonArchiveDetail(seasonId);
      res.status(200).json(data);
    } catch (error) {
      next(error);
    }
  },
);

rankingsRouter.get(
  "/championship-records",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const records = await getChampionshipRecords();
      res.status(200).json({ records });
    } catch (error) {
      next(error);
    }
  },
);
