import http from "http";
import { createApp } from "./app";
import { disconnectPostgres } from "./config/database";
import { env } from "./config/env";
import { disconnectRedis } from "./config/redis";
import { finalizeCompletedSeasons } from "./rankings/season-archive.service";
import { ensureTeamsSeeded } from "./services/team.service";
import { initializeSocketServer, stopSocketBackgroundTasks } from "./sockets";
import { logger } from "./utils/logger";

const app = createApp();
const httpServer = http.createServer(app);
const io = initializeSocketServer(httpServer);

async function bootstrap(): Promise<void> {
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

  httpServer.listen(env.PORT, () => {
    logger.info(`Server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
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
