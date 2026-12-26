import cors from "cors";
import express from "express";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import { friendRouter } from "./routes/friend.routes";
import { healthRouter } from "./routes/health.routes";
import { playerRouter } from "./routes/player.routes";
import { practiceRouter } from "./routes/practice.routes";
import { questionsRouter } from "./routes/questions.routes";
import { rankingsRouter } from "./routes/rankings.routes";
import { securityRouter } from "./routes/security.routes";
import { sessionRouter } from "./routes/session.routes";
import { teamRouter } from "./routes/team.routes";

export function createApp(options?: { enableFrontendFallback?: boolean }) {
  const app = express();
  app.set("trust proxy", 1);

  const allowedOrigins = env.CORS_ORIGIN.split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error("CORS origin not allowed"));
        }
      },
      credentials: true,
    }),
  );
  app.use(express.json());

  app.use("/api", healthRouter);
  app.use("/api/session", sessionRouter);
  app.use("/api/teams", teamRouter);
  app.use("/api/player", playerRouter);
  app.use("/api/practice", practiceRouter);
  app.use("/api/questions", questionsRouter);
  app.use("/api/friend", friendRouter);
  app.use("/api/rankings", rankingsRouter);
  app.use("/api/security", securityRouter);

  if (options?.enableFrontendFallback) {
    app.use("/api", notFoundHandler);
  } else {
    app.use(notFoundHandler);
  }
  app.use(errorHandler);

  return app;
}
