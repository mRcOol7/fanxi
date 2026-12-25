import { Router } from "express";
import { healthCheckController } from "../controllers/health.controller";

export const healthRouter = Router();

healthRouter.get("/health", healthCheckController);
