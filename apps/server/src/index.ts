import fs from "fs";
import http from "http";
import path from "path";
import { createRequire } from "module";
import type { Request, Response } from "express";
import { createApp } from "./app";
import { disconnectPostgres } from "./config/database";
import { env } from "./config/env";
import { disconnectRedis, ensureRedisConnected } from "./config/redis";
import { finalizeCompletedSeasons } from "./rankings/season-archive.service";
import { ensureTeamsSeeded } from "./services/team.service";
import { initializeSocketServer, stopSocketBackgroundTasks } from "./sockets";
import { logger } from "./utils/logger";

const shouldServeWeb = env.NODE_ENV === "production" || env.SERVE_WEB;
const app = createApp({ enableFrontendFallback: shouldServeWeb });
const httpServer = http.createServer(app);
const io = initializeSocketServer(httpServer);

async function attachNextFrontend(): Promise<void> {
  if (!shouldServeWeb) return;

  const webDir = path.resolve(__dirname, "../../web");
  if (!fs.existsSync(path.join(webDir, ".next"))) {
    logger.warn(`Next.js build not found at ${webDir}/.next; serving API only.`);
    return;
  }

  const reqFromWeb = createRequire(path.join(webDir, "package.json"));
  const nextFactory = reqFromWeb("next") as (opts: {
    dev: boolean;
    dir: string;
  }) => {
    prepare: () => Promise<void>;
    getRequestHandler: () => (req: Request, res: Response) => unknown;
  };

  const nextApp = nextFactory({ dev: false, dir: webDir });
  await nextApp.prepare();
  const handle = nextApp.getRequestHandler();

  // Mount Next.js handler for all non-/api requests (Socket.IO uses httpServer upgrade/requests directly)
  app.use((req, res) => {
    void handle(req, res);
  });

  logger.info(`Next.js production handler attached from ${webDir}`);
}

async function bootstrap(): Promise<void> {
  await attachNextFrontend();

  try {
    await ensureRedisConnected();
  } catch (error) {
    logger.warn(
      `Redis not ready at startup (will retry automatically): ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }

  try {
    await ensureTeamsSeeded();
    const finalized = await finalizeCompletedSeasons();
    if (finalized.length > 0) {
      logger.info(`Finalized completed seasons: ${finalized.join(", ")}`);
    }
  } catch (error) {
    logger.warn(
      `Could not verify startup tasks: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }

  const seasonRolloverTimer = setInterval(() => {
    void finalizeCompletedSeasons().catch((err) => {
      logger.warn(
        `Scheduled season finalization check failed: ${err instanceof Error ? err.message : "unknown error"}`,
      );
    });
  }, 60 * 60 * 1000);
  seasonRolloverTimer.unref();

  httpServer.listen(env.PORT, "0.0.0.0", () => {
    logger.info(`Server listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
  });
}

void bootstrap();

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`Received ${signal}. Starting graceful shutdown...`);
  stopSocketBackgroundTasks();

  io.close(() => {
    logger.info("Socket.IO server closed.");
  });

  httpServer.close(async () => {
    try {
      await Promise.all([disconnectPostgres(), disconnectRedis()]);
      logger.info("Database and Redis connections closed.");
      process.exit(0);
    } catch (error) {
      logger.error("Error during graceful shutdown", error);
      process.exit(1);
    }
  });

  setTimeout(() => {
    logger.error("Forced shutdown after timeout.");
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
