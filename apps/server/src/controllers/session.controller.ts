import type { NextFunction, Request, Response } from "express";
import {
  createAnonymousSession,
  findValidSession,
  toSessionResponse,
} from "../services/session.service";
import {
  parseCookies,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from "../utils/cookies";

export async function createOrReuseAnonymousSessionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const existingToken = cookies[SESSION_COOKIE_NAME];

    if (existingToken) {
      const existing = await findValidSession(existingToken);
      if (existing) {
        setSessionCookie(res, existing.rawToken);
        res.status(200).json(toSessionResponse(existing));
        return;
      }
    }

    const created = await createAnonymousSession();
    setSessionCookie(res, created.rawToken);
    res.status(201).json(toSessionResponse(created));
  } catch (error) {
    next(error);
  }
}

export async function getSessionMeController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const ctx = req.playerContext!;
    setSessionCookie(res, ctx.rawToken);
    res.status(200).json(toSessionResponse(ctx));
  } catch (error) {
    next(error);
  }
}
