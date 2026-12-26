import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";
import { getTeamLeaderboard } from "../rankings/team-leaderboard.service";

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
