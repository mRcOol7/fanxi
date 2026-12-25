import { PrismaClient } from "@prisma/client";
import { HealthState, type ServiceHealth } from "@fanxi/shared";
import { env } from "./env";

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: env.DATABASE_URL,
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
