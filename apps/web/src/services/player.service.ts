import type {
  AnonymousSessionResponse,
  HistoryMatchTypeFilter,
  HistoryOutcomeFilter,
  MultiplayerMatchStatePayload,
  PlayerAnalyticsResponse,
  PlayerMatchHistoryResponse,
  PublicPlayerPreferences,
  PublicPlayerStats,
  RatingChartRange,
  UpdatePreferencesRequest,
} from "@fanxi/shared";
import { ENV } from "@/config/env";

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || fallback;
  } catch {
    return fallback;
  }
}

export async function initAnonymousSession(): Promise<AnonymousSessionResponse> {
  const response = await fetch(`${ENV.API_URL}/api/session/anonymous`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, "Unable to initialize session"));
  }

  return response.json() as Promise<AnonymousSessionResponse>;
}

export async function savePlayerTeam(
  teamCode: string,
  csrfToken: string,
): Promise<{ stats: PublicPlayerStats }> {
  const response = await fetch(`${ENV.API_URL}/api/player/team`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify({ teamCode }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, "Unable to save team selection"));
  }

  return response.json() as Promise<{ stats: PublicPlayerStats }>;
}

export async function savePlayerPreferences(
  patch: UpdatePreferencesRequest,
  csrfToken: string,
): Promise<{ preferences: PublicPlayerPreferences }> {
  const response = await fetch(`${ENV.API_URL}/api/player/preferences`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify(patch),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, "Unable to save preferences"));
  }

  return response.json() as Promise<{ preferences: PublicPlayerPreferences }>;
}

export async function fetchPlayerStats(
  category?: string,
): Promise<{ stats: PublicPlayerStats }> {
  const query = category
    ? `?category=${encodeURIComponent(category)}`
    : "";
  const response = await fetch(`${ENV.API_URL}/api/player/stats${query}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, "Unable to load player stats"));
  }

  return response.json() as Promise<{ stats: PublicPlayerStats }>;
}

export async function fetchPlayerHistory(params: {
  page: number;
  limit?: number;
  matchType: HistoryMatchTypeFilter;
  outcome: HistoryOutcomeFilter;
  category: string;
}): Promise<PlayerMatchHistoryResponse> {
  const qs = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit ?? 20),
    matchType: params.matchType,
    outcome: params.outcome,
    category: params.category,
  });

  const response = await fetch(`${ENV.API_URL}/api/player/history?${qs.toString()}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, "Unable to load match history"));
  }

  return response.json() as Promise<PlayerMatchHistoryResponse>;
}

export async function fetchPlayerAnalytics(params: {
  category: string;
  range: RatingChartRange;
}): Promise<PlayerAnalyticsResponse> {
  const qs = new URLSearchParams({
    category: params.category,
    range: params.range,
  });

  const response = await fetch(`${ENV.API_URL}/api/player/analytics?${qs.toString()}`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, "Unable to load analytics"));
  }

  return response.json() as Promise<PlayerAnalyticsResponse>;
}

export async function fetchHistoricalMatch(
  matchId: string,
): Promise<{ match: MultiplayerMatchStatePayload }> {
  const response = await fetch(
    `${ENV.API_URL}/api/player/history/${encodeURIComponent(matchId)}`,
    {
      method: "GET",
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, "Unable to load match scorecard"));
  }

  return response.json() as Promise<{ match: MultiplayerMatchStatePayload }>;
}
