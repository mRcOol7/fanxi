export type PublicStrategy = "defensive" | "balanced" | "aggressive";

export interface ScoringPreview {
  runs: number;
  isWicket: boolean;
  label: string;
  explanation: string;
}

function capitalizeStrategy(strategy: PublicStrategy): string {
  return strategy.charAt(0).toUpperCase() + strategy.slice(1);
}

export function calculatePublicDeliveryOutcome(
  batterCorrect: boolean,
  bowlerCorrect: boolean,
  strategy: PublicStrategy,
): ScoringPreview {
  const stratLabel = `${capitalizeStrategy(strategy)} shot`;
  const batterText = batterCorrect ? "Batter correct" : "batter wrong";
  const bowlerText = bowlerCorrect ? "bowler correct" : "bowler wrong";

  if (batterCorrect && bowlerCorrect) {
    const runs = strategy === "defensive" ? 1 : strategy === "balanced" ? 2 : 3;
    const label =
      runs === 1 ? "Quick single!" : runs === 2 ? "Good running!" : "Three runs!";
    return {
      runs,
      isWicket: false,
      label,
      explanation: `${stratLabel}. ${batterText}, ${bowlerText}. ${runs} run${runs === 1 ? "" : "s"}.`,
    };
  }

  if (batterCorrect && !bowlerCorrect) {
    const runs = strategy === "defensive" ? 2 : strategy === "balanced" ? 4 : 6;
    const label =
      runs === 6 ? "SIX!" : runs === 4 ? "FOUR!" : "Good running!";
    return {
      runs,
      isWicket: false,
      label,
      explanation: `${stratLabel}. ${batterText}, ${bowlerText}. ${runs} runs.`,
    };
  }

  if (!batterCorrect && bowlerCorrect) {
    if (strategy === "defensive") {
      return {
        runs: 0,
        isWicket: false,
        label: "Dot ball!",
        explanation: `${stratLabel}. Batter wrong, bowler correct. 0 runs.`,
      };
    }
    return {
      runs: 0,
      isWicket: true,
      label: "WICKET!",
      explanation: `${stratLabel}. Batter wrong, bowler correct. Wicket.`,
    };
  }

  // Both wrong
  if (strategy === "aggressive") {
    return {
      runs: 0,
      isWicket: true,
      label: "WICKET!",
      explanation: `${stratLabel}. Batter wrong, bowler wrong. Wicket.`,
    };
  }

  return {
    runs: 0,
    isWicket: false,
    label: "Dot ball!",
    explanation: `${stratLabel}. Batter wrong, bowler wrong. 0 runs.`,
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
