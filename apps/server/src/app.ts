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

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.CORS_ORIGIN,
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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
