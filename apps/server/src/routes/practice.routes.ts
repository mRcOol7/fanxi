import { Router } from "express";
import {
  abandonPracticeController,
  advancePracticeController,
  callTossController,
  getActivePracticeController,
  getAvailabilityController,
  selectStrategyController,
  startPracticeController,
  submitAnswerController,
  tickPracticeController,
  tossDecisionController,
} from "../controllers/practice.controller";
import {
  requireAnonymousSession,
  requireCsrf,
} from "../middleware/auth.middleware";

export const practiceRouter = Router();

practiceRouter.get("/availability", getAvailabilityController);

practiceRouter.use(requireAnonymousSession);
practiceRouter.get("/active", getActivePracticeController);
practiceRouter.post("/start", requireCsrf, startPracticeController);
practiceRouter.post("/:matchId/toss", requireCsrf, callTossController);
practiceRouter.post("/:matchId/toss-decision", requireCsrf, tossDecisionController);
practiceRouter.post("/:matchId/advance", requireCsrf, advancePracticeController);
practiceRouter.post("/:matchId/strategy", requireCsrf, selectStrategyController);
practiceRouter.post("/:matchId/answer", requireCsrf, submitAnswerController);
practiceRouter.post("/:matchId/tick", requireCsrf, tickPracticeController);
practiceRouter.delete("/:matchId", requireCsrf, abandonPracticeController);
