import type { NextFunction, Request, Response } from "express";
import { HealthState } from "@fanxi/shared";
import { getSystemHealth } from "../services/health.service";

export async function healthCheckController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const health = await getSystemHealth();
    const statusCode = health.status === HealthState.UP ? 200 : 503;
    res.status(statusCode).json(health);
  } catch (error) {
    next(error);
  }
}
