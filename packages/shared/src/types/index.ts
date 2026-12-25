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
  tutorialCompleted: boolean;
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
  tutorialCompleted?: boolean;
}

/**
 * Safe public delivery types — never include answer keys, permanent option IDs,
 * source internals, or explanations prior to delivery closure.
 */
export interface PublicDeliveryOption {
  tempId: string;
  text: string;
}

export interface PublicDeliveryPayload {
  deliveryId: string;
  inningsNumber: 1 | 2;
  ballNumber: number;
  category: string;
  difficulty: "easy" | "medium" | "hard";
  language: string;
  questionText: string;
  options: PublicDeliveryOption[];
  issuedAt: string;
}

export interface PublicDeliveryRevealPayload {
  deliveryId: string;
  correctOptionTempId: string;
  correctAnswerText: string;
  explanation: string | null;
}
