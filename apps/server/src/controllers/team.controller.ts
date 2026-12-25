import type { NextFunction, Request, Response } from "express";
import { listActiveTeams } from "../services/team.service";

export async function listTeamsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const teams = await listActiveTeams();
    res.status(200).json({ teams });
  } catch (error) {
    next(error);
  }
}
