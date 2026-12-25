export interface CommentaryInput {
  runs: number;
  isWicket: boolean;
  ballsBowled: number;
  maxBalls: number;
  wickets: number;
  maxWickets: number;
  target: number | null;
  superOverRound: number;
  totalRuns: number;
  previousBallLabel?: string;
  previousCommentary?: string;
}

export function buildContextualCommentary(input: CommentaryInput): string {
  const {
    runs,
    isWicket,
    ballsBowled,
    maxBalls,
    wickets,
    maxWickets,
    target,
    superOverRound,
    totalRuns,
    previousBallLabel,
    previousCommentary,
  } = input;

  const base = isWicket
    ? "WICKET!"
    : runs === 6
      ? "SIX!"
      : runs === 4
        ? "FOUR!"
        : runs === 3
          ? "Three runs!"
          : runs === 2
            ? "Good running!"
            : runs === 1
              ? "Quick single!"
              : "Dot ball!";

  const candidates: string[] = [];

  if (target !== null && totalRuns >= target) {
    candidates.push(`${base} Target achieved — match won!`);
  } else if (
    ballsBowled >= maxBalls &&
    target !== null &&
    totalRuns < target - 1
  ) {
    const margin = target - 1 - totalRuns;
    candidates.push(`${base} Defended by ${margin} run${margin === 1 ? "" : "s"}!`);
  } else if (
    !isWicket &&
    (runs === 4 || runs === 6) &&
    (previousBallLabel === "4" || previousBallLabel === "6")
  ) {
    candidates.push(`${base} Back-to-back boundaries!`);
  } else if (wickets === maxWickets - 1 && isWicket) {
    candidates.push(`${base} Last wicket remaining.`);
  } else if (target !== null) {
    const needed = Math.max(0, target - totalRuns);
    const left = Math.max(0, maxBalls - ballsBowled);
    if (left > 0) {
      candidates.push(
        `${base} Need ${needed} run${needed === 1 ? "" : "s"} from ${left} ball${left === 1 ? "" : "s"}.`,
      );
    }
  } else if (superOverRound > 0) {
    candidates.push(`${base} Super Over pressure!`);
  } else if (ballsBowled === 1) {
    candidates.push(`${base} First delivery of the innings.`);
  } else if (ballsBowled === maxBalls) {
    candidates.push(`${base} Final ball of the innings.`);
  }

  for (const line of candidates) {
    if (line !== previousCommentary) return line;
  }

  return base;
}
