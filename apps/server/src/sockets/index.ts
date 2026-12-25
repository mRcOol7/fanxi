import { randomUUID } from "crypto";
import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type InterServerEvents,
  type ServerToClientEvents,
  type SocketData,
} from "@fanxi/shared";
import { env } from "../config/env";
import { findValidSession } from "../services/session.service";
import { parseCookies, SESSION_COOKIE_NAME } from "../utils/cookies";
import { logger } from "../utils/logger";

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

  // Authenticate using HTTP-only anonymous session cookie (never trust client-declared IDs)
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];

      if (rawToken) {
        const ctx = await findValidSession(rawToken);
        if (ctx) {
          socket.data.sessionId = ctx.sessionId;
          socket.data.authenticated = true;
          socket.data.connectedAt = new Date().toISOString();
          return next();
        }
      }

      socket.data.sessionId = randomUUID();
      socket.data.authenticated = false;
      socket.data.connectedAt = new Date().toISOString();
      return next();
    } catch {
      socket.data.sessionId = randomUUID();
      socket.data.authenticated = false;
      socket.data.connectedAt = new Date().toISOString();
      return next();
    }
  });

  io.on("connection", (socket) => {
    logger.info(
      `Socket connected: ${socket.id} (authenticated=${socket.data.authenticated})`,
    );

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
