export const DEFAULT_CATEGORY_RATING = 1200;
export const PLACEMENT_MATCH_COUNT = 20;
export const PLACEMENT_K_FACTOR = 40;
export const STANDARD_K_FACTOR = 16;

export type EloMatchOutcome = "win" | "loss" | "draw";

export interface EloCalculationInput {
  rating: number;
  opponentRating: number;
  completedRankedGamesInCategory: number;
  outcome: EloMatchOutcome;
  isForfeit?: boolean;
}

export interface EloCalculationResult {
  oldRating: number;
  newRating: number;
  delta: number;
  expectedScore: number;
  actualScore: number;
  kFactor: number;
  multiplier: number;
}

export function getKFactor(completedRankedGamesInCategory: number): number {
  return completedRankedGamesInCategory < PLACEMENT_MATCH_COUNT
    ? PLACEMENT_K_FACTOR
    : STANDARD_K_FACTOR;
}

export function calculateExpectedScore(
  rating: number,
  opponentRating: number,
): number {
  return 1 / (1 + Math.pow(10, (opponentRating - rating) / 400));
}

export function getActualScore(outcome: EloMatchOutcome): number {
  if (outcome === "win") return 1;
  if (outcome === "draw") return 0.5;
  return 0;
}

/**
 * Deterministic server-side Elo calculation for FanXI Brain Cricket.
 * - Pre-match ratings are used for both players.
 * - Minimum gain for a win = +1.
 * - Minimum normal loss = -1.
 * - Draw may increase, decrease, or preserve rating.
 * - Forfeit loser receives twice the normal loss; forfeit winner receives normal win gain.
 */
export function calculatePlayerEloUpdate(
  input: EloCalculationInput,
): EloCalculationResult {
  const {
    rating,
    opponentRating,
    completedRankedGamesInCategory,
    outcome,
    isForfeit = false,
  } = input;

  const expectedScore = calculateExpectedScore(rating, opponentRating);
  const actualScore = getActualScore(outcome);
  const kFactor = getKFactor(completedRankedGamesInCategory);
  const rawDelta = Math.round(kFactor * (actualScore - expectedScore));

  let normalDelta: number;
  if (outcome === "win") {
    normalDelta = Math.max(1, rawDelta);
  } else if (outcome === "loss") {
    normalDelta = Math.min(-1, rawDelta);
  } else {
    normalDelta = rawDelta;
  }

  const multiplier = isForfeit && outcome === "loss" ? 2 : 1;
  const delta = normalDelta * multiplier;
  const newRating = Math.max(0, rating + delta);

  return {
    oldRating: rating,
    newRating,
    delta: newRating - rating,
    expectedScore,
    actualScore,
    kFactor,
    multiplier,
  };
}
