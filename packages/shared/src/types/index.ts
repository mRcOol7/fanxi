import { HealthState } from "../enums";

export interface ServiceHealth {
  status: HealthState;
  latencyMs?: number;
  message?: string;
}

export interface HealthCheckResponse {
  status: HealthState;
  timestamp: string;
  uptimeSeconds: number;
  services: {
    backend: ServiceHealth;
    postgres: ServiceHealth;
    redis: ServiceHealth;
  };
}

export interface SocketAuthPayload {
  sessionToken?: string;
  clientVersion?: string;
}
