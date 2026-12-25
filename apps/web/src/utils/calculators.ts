export type PublicStrategy = "defensive" | "balanced" | "aggressive";

export interface ScoringPreview {
  runs: number;
  isWicket: boolean;
  label: string;
  explanation: string;
}

export function calculatePublicDeliveryOutcome(
  batterCorrect: boolean,
  bowlerCorrect: boolean,
  strategy: PublicStrategy,
): ScoringPreview {
  if (batterCorrect && bowlerCorrect) {
    const runs = strategy === "defensive" ? 1 : strategy === "balanced" ? 2 : 3;
    return {
      runs,
      isWicket: false,
      label: `${runs} run${runs === 1 ? "" : "s"}`,
      explanation: `Both answered correctly. On ${strategy}, the batter scores ${runs}.`,
    };
  }

  if (batterCorrect && !bowlerCorrect) {
    const runs = strategy === "defensive" ? 2 : strategy === "balanced" ? 4 : 6;
    return {
      runs,
      isWicket: false,
      label: runs === 6 ? "6 (Six)" : runs === 4 ? "4 (Four)" : "2 runs",
      explanation: `Batter beat the bowler (${strategy} strategy) for ${runs} runs.`,
    };
  }

  if (!batterCorrect && bowlerCorrect) {
    if (strategy === "defensive") {
      return {
        runs: 0,
        isWicket: false,
        label: "0 (Dot ball)",
        explanation: "Bowler answered correctly, but Defensive protected the batter's wicket.",
      };
    }
    return {
      runs: 0,
      isWicket: true,
      label: "W (Wicket)",
      explanation: `Bowler answered correctly while batter missed on ${strategy} — wicket falls.`,
    };
  }

  // Both wrong
  if (strategy === "aggressive") {
    return {
      runs: 0,
      isWicket: true,
      label: "W (Wicket)",
      explanation: "Both missed, and Aggressive risk costs a wicket.",
    };
  }

  return {
    runs: 0,
    isWicket: false,
    label: "0 (Dot ball)",
    explanation: `Both missed on ${strategy}; dot ball with no wicket lost.`,
  };
}

export interface TargetCalculatorInput {
  firstInningsScore: number;
  currentChasingScore: number;
  ballsCompleted: number;
  wicketsLost: number;
}

export interface TargetCalculatorOutput {
  valid: boolean;
  error?: string;
  target: number;
  requiredRuns: number;
  remainingBalls: number;
  remainingWickets: number;
  maxAchievableScore: number;
  requiredRunRate: number | null;
  status: "won" | "lost" | "tied" | "chasing";
  statusLabel: string;
}

export function calculateTargetState(
  input: TargetCalculatorInput,
): TargetCalculatorOutput {
  const { firstInningsScore, currentChasingScore, ballsCompleted, wicketsLost } = input;

  const invalidNumbers =
    !Number.isInteger(firstInningsScore) ||
    !Number.isInteger(currentChasingScore) ||
    !Number.isInteger(ballsCompleted) ||
    !Number.isInteger(wicketsLost);

  const outOfRange =
    firstInningsScore < 0 ||
    firstInningsScore > 36 ||
    currentChasingScore < 0 ||
    currentChasingScore > 36 ||
    ballsCompleted < 0 ||
    ballsCompleted > 6 ||
    wicketsLost < 0 ||
    wicketsLost > 2;

  let error: string | undefined;
  if (invalidNumbers || outOfRange) {
    error = "Values must be integers within 1-over limits (0–36 runs, 0–6 balls, 0–2 wickets).";
  } else if (wicketsLost > ballsCompleted) {
    error = "Wickets lost cannot exceed balls completed.";
  } else if (currentChasingScore > ballsCompleted * 6) {
    error = "Current chasing score cannot exceed 6 runs per ball completed.";
  }

  const target = firstInningsScore + 1;
  const remainingBalls = Math.max(0, 6 - ballsCompleted);
  const remainingWickets = Math.max(0, 2 - wicketsLost);
  const requiredRuns = Math.max(0, target - currentChasingScore);
  const maxAchievableScore =
    wicketsLost >= 2 ? currentChasingScore : currentChasingScore + remainingBalls * 6;

  const requiredRunRate =
    requiredRuns === 0
      ? 0
      : remainingBalls > 0 && wicketsLost < 2
        ? Number((requiredRuns / (remainingBalls / 6)).toFixed(2))
        : null;

  let status: TargetCalculatorOutput["status"] = "chasing";
  let statusLabel = "Chasing";

  if (currentChasingScore >= target) {
    status = "won";
    statusLabel = `Won by ${remainingWickets} wicket${remainingWickets === 1 ? "" : "s"}`;
  } else if (ballsCompleted >= 6 || wicketsLost >= 2) {
    if (currentChasingScore === firstInningsScore) {
      status = "tied";
      statusLabel = "Tied — triggers Super Over";
    } else {
      status = "lost";
      const margin = firstInningsScore - currentChasingScore;
      statusLabel = `Lost by ${margin} run${margin === 1 ? "" : "s"}`;
    }
  } else if (maxAchievableScore < target) {
    statusLabel =
      maxAchievableScore === firstInningsScore
        ? "Chasing (max possible is a tie)"
        : "Chasing (target out of reach)";
  }

  return {
    valid: !error,
    error,
    target,
    requiredRuns,
    remainingBalls,
    remainingWickets,
    maxAchievableScore,
    requiredRunRate,
    status,
    statusLabel,
  };
}
