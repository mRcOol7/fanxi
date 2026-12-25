import { Router } from "express";
import {
  createOrReuseAnonymousSessionController,
  getSessionMeController,
} from "../controllers/session.controller";
import { requireAnonymousSession } from "../middleware/auth.middleware";

export const sessionRouter = Router();

sessionRouter.post("/anonymous", createOrReuseAnonymousSessionController);
sessionRouter.get("/me", requireAnonymousSession, getSessionMeController);
