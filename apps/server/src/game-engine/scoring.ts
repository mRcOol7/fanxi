import type { BattingStrategy, DeliveryOutcome, InningsMetrics, InningsScorecard } from "./types";

/**
 * Deterministic server-side Brain Cricket scoring function.
 *
 * Matrix:
 * Batter   Bowler   Defensive  Balanced  Aggressive
 * Correct  Correct      1         2          3
 * Correct  Wrong        2         4          6
 * Wrong    Correct      0         W          W
 * Wrong    Wrong        0         0          W
 */
export function calculateDeliveryOutcome(
  batterCorrect: boolean,
  bowlerCorrect: boolean,
  strategy: BattingStrategy,
): DeliveryOutcome {
  let runs = 0;
  let isWicket = false;

  if (batterCorrect && bowlerCorrect) {
    runs = strategy === "defensive" ? 1 : strategy === "balanced" ? 2 : 3;
  } else if (batterCorrect && !bowlerCorrect) {
    runs = strategy === "defensive" ? 2 : strategy === "balanced" ? 4 : 6;
  } else if (!batterCorrect && bowlerCorrect) {
    if (strategy === "defensive") {
      runs = 0;
    } else {
      isWicket = true;
    }
  } else {
    // Wrong / Wrong
    if (strategy === "aggressive") {
      isWicket = true;
    } else {
      runs = 0;
    }
  }

  const isBoundary = !isWicket && runs === 4;
  const isSix = !isWicket && runs === 6;
  const isDot = !isWicket && runs === 0;
  const label = isWicket ? "W" : String(runs);

  return {
    runs,
    isWicket,
    isBoundary,
    isSix,
    isDot,
    label,
  };
}

/**
 * Converts completed balls into cricket over notation (e.g., 5 -> "0.5", 6 -> "1.0").
 */
export function formatOverNotation(ballsBowled: number): string {
  const completedOvers = Math.floor(ballsBowled / 6);
  const ballsInOver = ballsBowled % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function computeInningsMetrics(innings: InningsScorecard): InningsMetrics {
  const ballsRemaining = Math.max(0, innings.maxBalls - innings.ballsBowled);
  const oversFaced = innings.ballsBowled / 6;
  const currentRunRate =
    oversFaced > 0 ? Number((innings.runs / oversFaced).toFixed(2)) : 0;

  const runsRequired =
    innings.target !== null ? Math.max(0, innings.target - innings.runs) : null;

  const requiredRunRate =
    runsRequired !== null && ballsRemaining > 0
      ? Number((runsRequired / (ballsRemaining / 6)).toFixed(2))
      : runsRequired === 0
        ? 0
        : null;

  const isAllOut = innings.wickets >= innings.maxWickets;
  const maxAchievableScore = isAllOut ? innings.runs : innings.runs + ballsRemaining * 6;

  return {
    runs: innings.runs,
    wickets: innings.wickets,
    ballsBowled: innings.ballsBowled,
    ballsRemaining,
    overNotation: formatOverNotation(innings.ballsBowled),
    runsRequired,
    currentRunRate,
    requiredRunRate,
    maxAchievableScore,
  };
}
