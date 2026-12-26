import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  requireAnonymousSession,
  requireCsrf,
} from "../middleware/auth.middleware";
import { AppError } from "../middleware/error.middleware";
import { createRateLimiter } from "../middleware/rate-limit.middleware";
import {
  QUESTION_REPORT_REASONS,
  submitQuestionReport,
} from "../questions/report.service";

export const questionsRouter = Router();

const reportLimiter = createRateLimiter({
  prefix: "questions:report",
  maxRequests: 10,
  windowSeconds: 3600,
  keyMode: "session",
  message: "You have reached the hourly question report limit (10 per hour).",
});

const reportBodySchema = z
  .object({
    reason: z.enum(QUESTION_REPORT_REASONS),
    comment: z.string().max(300).optional(),
    deliveryId: z.string().min(1).max(128).optional(),
    matchBall: z
      .object({
        matchId: z.string().min(1).max(128),
        superOverRound: z.number().int().min(0).max(3),
        inningsNumber: z.number().int().min(1).max(2),
        ballNumber: z.number().int().min(1).max(6),
      })
      .optional(),
  })
  .refine((data) => Boolean(data.deliveryId || data.matchBall), {
    message: "Either deliveryId or matchBall is required.",
  });

questionsRouter.post(
  "/report",
  requireAnonymousSession,
  requireCsrf,
  reportLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = reportBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError("Invalid question report payload.", 400);
      }

      const result = await submitQuestionReport({
        playerId: req.playerContext!.playerId,
        reason: parsed.data.reason,
        comment: parsed.data.comment,
        deliveryId: parsed.data.deliveryId,
        matchBall: parsed.data.matchBall,
      });

      res.status(201).json({
        ...result,
        message: "Thanks. We'll review this question.",
      });
    } catch (error) {
      next(error);
    }
  },
);
