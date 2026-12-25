import { HealthState, type HealthCheckResponse } from "@fanxi/shared";
import { checkPostgresHealth } from "../config/database";
import { checkRedisHealth } from "../config/redis";

export async function getSystemHealth(): Promise<HealthCheckResponse> {
  const [postgres, redis] = await Promise.all([
    checkPostgresHealth(),
    checkRedisHealth(),
  ]);

  const allDependenciesUp =
    postgres.status === HealthState.UP && redis.status === HealthState.UP;

  return {
    status: allDependenciesUp ? HealthState.UP : HealthState.DEGRADED,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    services: {
      backend: { status: HealthState.UP },
      postgres,
      redis,
    },
  };
}
