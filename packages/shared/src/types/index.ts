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
  clientVersion?: string;
}

export interface PublicTeam {
  code: string;
  shortName: string;
  fullName: string;
  logoPath: string;
  primaryColor: string;
  isActive: boolean;
}

export interface PublicPlayerStats {
  selectedTeamCode: string | null;
  selectedTeamName: string | null;
  rating: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  accuracy: number | null;
  teamLockedForSeason: boolean;
  seasonId: string;
}

export interface PublicPlayerPreferences {
  category: string;
  difficulty: string;
  soundEnabled: boolean;
  language: string;
}

export interface AnonymousSessionResponse {
  authenticated: boolean;
  csrfToken: string;
  stats: PublicPlayerStats;
  preferences: PublicPlayerPreferences;
}

export interface TeamsListResponse {
  teams: PublicTeam[];
}

export interface SelectTeamRequest {
  teamCode: string;
}

export interface UpdatePreferencesRequest {
  category?: string;
  difficulty?: string;
  soundEnabled?: boolean;
  language?: string;
}
