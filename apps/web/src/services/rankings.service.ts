import type {
  TeamLeaderboardPeriodParam,
  TeamLeaderboardResponse,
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
