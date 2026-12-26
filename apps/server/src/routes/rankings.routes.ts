import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";
import { getTeamFanLeaderboard } from "../rankings/fan-leaderboard.service";
import {
  getTeamHeadToHead,
  getTeamRivalsList,
} from "../rankings/rivalry.service";
import { getTeamLeaderboard } from "../rankings/team-leaderboard.service";
import { findValidSession } from "../services/session.service";
import { parseCookies, SESSION_COOKIE_NAME } from "../utils/cookies";

export const rankingsRouter = Router();

const periodSchema = z.enum(["season", "week", "all-time"]).default("season");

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
