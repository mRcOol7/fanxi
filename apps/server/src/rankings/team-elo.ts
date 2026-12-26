export const TEAM_DEFAULT_RATING = 1500;
export const TEAM_K_FACTOR = 16;
export const TEAM_PROVISIONAL_DAMPING = 100;
export const TEAM_DAILY_CONTRIBUTION_LIMIT = 40;

export type TeamRankingPeriodType = "SEASON" | "WEEK" | "ALL_TIME";

export const TEAM_QUALIFICATION_THRESHOLDS: Record<
  TeamRankingPeriodType,
  number
> = {
  SEASON: 300,
  WEEK: 100,
  ALL_TIME: 1000,
};

export type TeamMatchOutcome = "win" | "loss" | "draw";

export interface TeamEloCalculationInput {
  rawRating: number;
  opponentRawRating: number;
  matchesPlayedBefore: number;
  outcome: TeamMatchOutcome;
}

export interface TeamEloCalculationResult {
  oldRawRating: number;
  newRawRating: number;
  rawDelta: number;
  oldAdjustedRating: number;
  newAdjustedRating: number;
  adjustedDelta: number;
  expectedScore: number;
  actualScore: number;
  matchesPlayedAfter: number;
}

export function calculateTeamExpectedScore(
  rawRating: number,
  opponentRawRating: number,
): number {
  return 1 / (1 + Math.pow(10, (opponentRawRating - rawRating) / 400));
}

export function calculateAdjustedTeamRating(
  rawRating: number,
  matchesPlayed: number,
): number {
  if (matchesPlayed <= 0) return TEAM_DEFAULT_RATING;
  return (
    TEAM_DEFAULT_RATING +
    ((rawRating - TEAM_DEFAULT_RATING) * matchesPlayed) /
      (matchesPlayed + TEAM_PROVISIONAL_DAMPING)
  );
}

export function calculateTeamAccuracy(
  correctAnswers: number,
  incorrectAnswers: number,
  timeouts: number,
): number | null {
  const total = correctAnswers + incorrectAnswers + timeouts;
  if (total <= 0) return null;
  return (correctAnswers / total) * 100;
}

/**
 * Deterministic team Elo calculation:
 * - Both teams use pre-match raw ratings.
 * - Full decimal precision is preserved internally.
 * - Provisional adjustment is computed for leaderboard ordering & display.
 */
export function calculateTeamEloUpdate(
  input: TeamEloCalculationInput,
): TeamEloCalculationResult {
  const { rawRating, opponentRawRating, matchesPlayedBefore, outcome } = input;
  const actualScore = outcome === "win" ? 1 : outcome === "draw" ? 0.5 : 0;
  const expectedScore = calculateTeamExpectedScore(
    rawRating,
    opponentRawRating,
  );
  const rawDelta = TEAM_K_FACTOR * (actualScore - expectedScore);
  const newRawRating = rawRating + rawDelta;
  const matchesPlayedAfter = matchesPlayedBefore + 1;
  const oldAdjustedRating = calculateAdjustedTeamRating(
    rawRating,
    matchesPlayedBefore,
  );
  const newAdjustedRating = calculateAdjustedTeamRating(
    newRawRating,
    matchesPlayedAfter,
  );

  return {
    oldRawRating: rawRating,
    newRawRating,
    rawDelta,
    oldAdjustedRating,
    newAdjustedRating,
    adjustedDelta: newAdjustedRating - oldAdjustedRating,
    expectedScore,
    actualScore,
    matchesPlayedAfter,
  };
}
