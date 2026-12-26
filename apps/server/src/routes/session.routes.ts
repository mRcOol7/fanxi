import { Router } from "express";
import {
  createOrReuseAnonymousSessionController,
  getSessionMeController,
} from "../controllers/session.controller";
import { requireAnonymousSession } from "../middleware/auth.middleware";
import { createRateLimiter } from "../middleware/rate-limit.middleware";

export const sessionRouter = Router();

const sessionCreateLimiter = createRateLimiter({
  prefix: "session:create",
  maxRequests: 60,
  windowSeconds: 600,
  keyMode: "ip",
  message: "Too many session requests from this network.",
});

sessionRouter.post(
  "/anonymous",
  sessionCreateLimiter,
  createOrReuseAnonymousSessionController,
);
sessionRouter.get("/me", requireAnonymousSession, getSessionMeController);
