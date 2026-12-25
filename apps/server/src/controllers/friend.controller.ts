import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  createFriendRoom,
  getFriendRoomForViewer,
  joinFriendRoom,
  toPublicFriendRoomState,
} from "../matchmaking/friend-room.service";
import { emitFriendRoomState } from "../sockets";
import { AppError } from "../middleware/error.middleware";

const createRoomSchema = z.object({
  category: z.string().trim().min(1).max(40),
  difficultyMode: z.enum(["Standard", "Advanced"]),
});

const joinRoomSchema = z.object({
  teamCode: z.string().trim().min(2).max(10),
});

export async function createFriendRoomController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const parsed = createRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Invalid category or difficulty mode.", 400);
    }

    const room = await createFriendRoom(req.playerContext!.playerId, parsed.data);
    res.status(201).json({
      room: toPublicFriendRoomState(room, req.playerContext!.playerId),
    });
  } catch (err) {
    next(err);
  }
}

export async function getFriendRoomController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const roomCode = String(req.params.roomCode || "");
    if (!roomCode) {
      throw new AppError("Room code is required.", 400);
    }
    const room = await getFriendRoomForViewer(roomCode, req.playerContext!.playerId);
    res.json({ room });
  } catch (err) {
    next(err);
  }
}

export async function joinFriendRoomController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const roomCode = String(req.params.roomCode || "");
    if (!roomCode) {
      throw new AppError("Room code is required.", 400);
    }
    const parsed = joinRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Please select a valid IPL team.", 400);
    }

    const room = await joinFriendRoom(
      roomCode,
      req.playerContext!.playerId,
      parsed.data.teamCode,
    );
    emitFriendRoomState(room);
    res.json({
      room: toPublicFriendRoomState(room, req.playerContext!.playerId),
    });
  } catch (err) {
    next(err);
  }
}
