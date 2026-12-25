import { Router } from "express";
import {
  createFriendRoomController,
  getFriendRoomController,
  joinFriendRoomController,
} from "../controllers/friend.controller";
import {
  requireAnonymousSession,
  requireCsrf,
} from "../middleware/auth.middleware";

export const friendRouter = Router();

friendRouter.use(requireAnonymousSession);

friendRouter.post("/rooms", requireCsrf, createFriendRoomController);
friendRouter.get("/rooms/:roomCode", getFriendRoomController);
friendRouter.post("/rooms/:roomCode/join", requireCsrf, joinFriendRoomController);
