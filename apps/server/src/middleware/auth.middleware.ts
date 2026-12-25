import type { NextFunction, Request, Response } from "express";
import { AppError } from "./error.middleware";
import {
  findValidSession,
  type HydratedPlayerContext,
} from "../services/session.service";
import { parseCookies, SESSION_COOKIE_NAME } from "../utils/cookies";
import { verifyCsrfToken } from "../utils/crypto";

declare global {
  namespace Express {
    interface Request {
      playerContext?: HydratedPlayerContext;
    }
  }
}

export async function requireAnonymousSession(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];

    if (!rawToken) {
      throw new AppError("Anonymous session required", 401);
    }

    const ctx = await findValidSession(rawToken);
    if (!ctx) {
      throw new AppError("Session expired or invalid", 401);
    }

    req.playerContext = ctx;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  const ctx = req.playerContext;
  if (!ctx) {
    return next(new AppError("Anonymous session required", 401));
  }

  const headerToken = req.header("x-csrf-token") ?? "";
  if (!verifyCsrfToken(ctx.rawToken, headerToken)) {
    return next(new AppError("Invalid or missing CSRF token", 403));
  }

  next();
}
