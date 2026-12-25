import { randomUUID } from "crypto";
import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { z } from "zod";
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type InterServerEvents,
  type ServerToClientEvents,
  type SocketData,
} from "@fanxi/shared";
import { env } from "../config/env";
import { logger } from "../utils/logger";

const socketAuthSchema = z.object({
  sessionToken: z.string().min(1).optional(),
  clientVersion: z.string().optional(),
});

export type TypedSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export function initializeSocketServer(httpServer: HttpServer): TypedSocketServer {
  const io: TypedSocketServer = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Authenticated-ready middleware foundation (anonymous sessions allowed)
  io.use((socket, next) => {
    const parsed = socketAuthSchema.safeParse(socket.handshake.auth);
    if (!parsed.success) {
      return next(new Error("Invalid socket handshake payload"));
    }

    const token = parsed.data.sessionToken;
    socket.data.sessionId = token ?? randomUUID();
    socket.data.authenticated = Boolean(token);
    socket.data.connectedAt = new Date().toISOString();

    return next();
  });

  io.on("connection", (socket) => {
    logger.info(`Socket connected: ${socket.id} (session=${socket.data.sessionId})`);

    socket.emit(SOCKET_EVENTS.CONNECTION_ACK, {
      socketId: socket.id,
      authenticated: socket.data.authenticated,
      serverTime: new Date().toISOString(),
    });

    socket.on(SOCKET_EVENTS.PING, (payload) => {
      socket.emit(SOCKET_EVENTS.PONG, {
        clientTime: payload.clientTime,
        serverTime: Date.now(),
      });
    });

    socket.on("disconnect", (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}
