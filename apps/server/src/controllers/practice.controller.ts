import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/error.middleware";
import { InsufficientQuestionsError } from "../questions/selection.service";
import {
  abandonPracticeMatch,
  advancePracticeMatch,
  callPracticeToss,
  getActivePracticeMatch,
  getPracticeCategoryAvailability,
  isInvalidMatchAction,
  selectPracticeStrategy,
  startPracticeMatch,
  submitPracticeAnswer,
  submitPracticeTossDecision,
  tickPracticeMatch,
} from "../services/practice.service";

const startSchema = z.object({
  opponentTeamCode: z.string().trim().min(2).max(10),
  botDifficulty: z.enum(["beginner", "intermediate", "expert"]),
  category: z.string().trim().min(1).max(40),
  difficultyMode: z.enum(["Standard", "Advanced"]),
});

const tossSchema = z.object({
  side: z.enum(["heads", "tails"]),
});

const tossDecisionSchema = z.object({
  choice: z.enum(["bat", "bowl"]),
});

const strategySchema = z.object({
  strategy: z.enum(["defensive", "balanced", "aggressive"]),
});

const answerSchema = z.object({
  tempId: z.string().trim().min(1).max(64),
});

function handlePracticeError(error: unknown, next: NextFunction): void {
  if (error instanceof InsufficientQuestionsError) {
    return next(new AppError(error.message, 409));
  }
  if (isInvalidMatchAction(error) && error instanceof Error) {
    return next(new AppError(error.message, 409));
  }
  next(error);
}

export async function getAvailabilityController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const categories = await getPracticeCategoryAvailability();
    res.status(200).json({ categories });
  } catch (error) {
    next(error);
  }
}

export async function getActivePracticeController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const match = getActivePracticeMatch(req.playerContext!.playerId);
    res.status(200).json({ match });
  } catch (error) {
    next(error);
  }
}

export async function startPracticeController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = startSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Invalid practice match configuration", 400);
    }
    const match = await startPracticeMatch(req.playerContext!.playerId, parsed.data);
    res.status(201).json({ match });
  } catch (error) {
    handlePracticeError(error, next);
  }
}

export function callTossController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const parsed = tossSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError("Invalid toss call", 400);
    const match = callPracticeToss(
      req.playerContext!.playerId,
      String(req.params.matchId),
      parsed.data.side,
    );
    res.status(200).json({ match });
  } catch (error) {
    handlePracticeError(error, next);
  }
}

export function tossDecisionController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const parsed = tossDecisionSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError("Invalid toss decision", 400);
    const match = submitPracticeTossDecision(
      req.playerContext!.playerId,
      String(req.params.matchId),
      parsed.data.choice,
    );
    res.status(200).json({ match });
  } catch (error) {
    handlePracticeError(error, next);
  }
}

export function advancePracticeController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const match = advancePracticeMatch(
      req.playerContext!.playerId,
      String(req.params.matchId),
    );
    res.status(200).json({ match });
  } catch (error) {
    handlePracticeError(error, next);
  }
}

export function selectStrategyController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const parsed = strategySchema.safeParse(req.body);
    if (!parsed.success) throw new AppError("Invalid strategy", 400);
    const match = selectPracticeStrategy(
      req.playerContext!.playerId,
      String(req.params.matchId),
      parsed.data.strategy,
    );
    res.status(200).json({ match });
  } catch (error) {
    handlePracticeError(error, next);
  }
}

export function submitAnswerController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const parsed = answerSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError("Invalid answer option", 400);
    const match = submitPracticeAnswer(
      req.playerContext!.playerId,
      String(req.params.matchId),
      parsed.data.tempId,
    );
    res.status(200).json({ match });
  } catch (error) {
    handlePracticeError(error, next);
  }
}

export function tickPracticeController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    const match = tickPracticeMatch(
      req.playerContext!.playerId,
      String(req.params.matchId),
    );
    res.status(200).json({ match });
  } catch (error) {
    handlePracticeError(error, next);
  }
}

export function abandonPracticeController(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  try {
    abandonPracticeMatch(
      req.playerContext!.playerId,
      String(req.params.matchId),
    );
    res.status(200).json({ abandoned: true });
  } catch (error) {
    handlePracticeError(error, next);
  }
}
