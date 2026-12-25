import type { HealthCheckResponse } from "@fanxi/shared";
import { ENV } from "@/config/env";

export async function fetchBackendHealth(): Promise<HealthCheckResponse> {
  const response = await fetch(`${ENV.API_URL}/api/health`, {
    cache: "no-store",
  });

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json() as Promise<HealthCheckResponse>;
  }

  throw new Error(`Health check failed with status ${response.status}`);
}
