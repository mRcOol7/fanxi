import type {
  TeamFanLeaderboardResponse,
  TeamHeadToHeadResponse,
  TeamLeaderboardPeriodParam,
  TeamLeaderboardResponse,
  TeamRivalsListResponse,
} from "@fanxi/shared";
import { ENV } from "@/config/env";

export async function fetchTeamLeaderboard(
  period: TeamLeaderboardPeriodParam,
  signal?: AbortSignal,
): Promise<TeamLeaderboardResponse> {
  const response = await fetch(
    `${ENV.API_URL}/api/rankings/teams?period=${encodeURIComponent(period)}`,
    {
      method: "GET",
      signal,
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load team rankings");
  }

  return response.json() as Promise<TeamLeaderboardResponse>;
}

export async function fetchTeamFanLeaderboard(
  teamCode: string,
  category: string,
  signal?: AbortSignal,
): Promise<TeamFanLeaderboardResponse> {
  const response = await fetch(
    `${ENV.API_URL}/api/rankings/teams/${encodeURIComponent(teamCode)}/fans?category=${encodeURIComponent(category)}`,
    {
      method: "GET",
      credentials: "include",
      signal,
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load fan leaderboard");
  }

  return response.json() as Promise<TeamFanLeaderboardResponse>;
}

export async function fetchTeamRivalsList(
  teamCode: string,
  period: TeamLeaderboardPeriodParam,
  signal?: AbortSignal,
): Promise<TeamRivalsListResponse> {
  const response = await fetch(
    `${ENV.API_URL}/api/rankings/teams/${encodeURIComponent(teamCode)}/rivals?period=${encodeURIComponent(period)}`,
    {
      method: "GET",
      signal,
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load team rivals");
  }

  return response.json() as Promise<TeamRivalsListResponse>;
}

export async function fetchTeamHeadToHead(
  teamCode: string,
  opponentCode: string,
  period: TeamLeaderboardPeriodParam,
  signal?: AbortSignal,
): Promise<TeamHeadToHeadResponse> {
  const response = await fetch(
    `${ENV.API_URL}/api/rankings/teams/${encodeURIComponent(teamCode)}/vs/${encodeURIComponent(opponentCode)}?period=${encodeURIComponent(period)}`,
    {
      method: "GET",
      signal,
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load head-to-head record");
  }

  return response.json() as Promise<TeamHeadToHeadResponse>;
}
