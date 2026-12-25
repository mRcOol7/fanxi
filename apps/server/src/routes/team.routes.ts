import { Router } from "express";
import { listTeamsController } from "../controllers/team.controller";

export const teamRouter = Router();

teamRouter.get("/", listTeamsController);
