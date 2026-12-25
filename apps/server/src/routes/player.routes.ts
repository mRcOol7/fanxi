import { Router } from "express";
import {
  getPlayerStatsController,
  selectTeamController,
  updatePreferencesController,
} from "../controllers/player.controller";
import {
  requireAnonymousSession,
  requireCsrf,
} from "../middleware/auth.middleware";

export const playerRouter = Router();

playerRouter.use(requireAnonymousSession);

playerRouter.get("/stats", getPlayerStatsController);
playerRouter.post("/team", requireCsrf, selectTeamController);
playerRouter.patch("/preferences", requireCsrf, updatePreferencesController);
