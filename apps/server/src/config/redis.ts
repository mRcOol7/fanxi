import Redis from "ioredis";
import { HealthState, type ServiceHealth } from "@fanxi/shared";
import { env } from "./env";

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  retryStrategy: () => null,
});

redis.on("error", () => {
  // Handled gracefully by health checks and callers.
});

export async function checkRedisHealth(): Promise<ServiceHealth> {
  const start = Date.now();
  try {
    if (redis.status === "wait" || redis.status === "end") {
      await redis.connect();
    }
    const pong = await redis.ping();
    return {
      status: pong === "PONG" ? HealthState.UP : HealthState.DOWN,
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    return {
      status: HealthState.DOWN,
      latencyMs: Date.now() - start,
      message: error instanceof Error ? error.message : "Redis connection failed",
    };
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redis.status !== "end") {
    try {
      await redis.quit();
    } catch {
      redis.disconnect();
    }
  }
}
