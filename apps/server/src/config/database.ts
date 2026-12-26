import { PrismaClient } from "@prisma/client";
import { HealthState, type ServiceHealth } from "@fanxi/shared";
import { env } from "./env";

function buildDatabaseUrl(): string {
  const raw = env.DATABASE_URL;
  if (env.NODE_ENV !== "production" || raw.includes("connection_limit=")) {
    return raw;
  }
  const sep = raw.includes("?") ? "&" : "?";
  return `${raw}${sep}connection_limit=5&pool_timeout=15`;
}

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: buildDatabaseUrl(),
    },
  },
});

export async function checkPostgresHealth(): Promise<ServiceHealth> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: HealthState.UP,
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    return {
      status: HealthState.DOWN,
      latencyMs: Date.now() - start,
      message: error instanceof Error ? error.message : "PostgreSQL connection failed",
    };
  }
}

export async function disconnectPostgres(): Promise<void> {
  await prisma.$disconnect();
}
