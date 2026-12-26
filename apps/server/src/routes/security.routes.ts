import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  requireAnonymousSession,
  requireCsrf,
} from "../middleware/auth.middleware";
import { createRateLimiter } from "../middleware/rate-limit.middleware";
import { AppError } from "../middleware/error.middleware";
import {
  getTurnstileVerificationStatus,
  verifyTurnstileToken,
} from "../services/turnstile.service";

export const securityRouter = Router();

const turnstileLimiter = createRateLimiter({
  prefix: "turnstile",
  maxRequests: 15,
  windowSeconds: 60,
  keyMode: "session_and_ip",
  message: "Too many verification attempts.",
});

const verifyBodySchema = z.object({
  token: z.string().min(1).max(2048),
});

securityRouter.get(
  "/turnstile/status",
  requireAnonymousSession,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.setHeader("Cache-Control", "private, no-store");
      const status = await getTurnstileVerificationStatus(
        req.playerContext!.playerId,
      );
      res.status(200).json(status);
    } catch (error) {
      next(error);
    }
  },
);

securityRouter.post(
  "/turnstile/verify",
  requireAnonymousSession,
  requireCsrf,
  turnstileLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = verifyBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError("Verification token is required.", 400);
      }

      const result = await verifyTurnstileToken({
        playerId: req.playerContext!.playerId,
        token: parsed.data.token,
        remoteIp: req.ip,
      });

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
);
