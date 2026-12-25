import type { BattingStrategy } from "./types";

export function buildViewerDeliveryCommentary(params: {
  strategy: BattingStrategy;
  batterCorrect: boolean;
  bowlerCorrect: boolean;
  batterTimedOut: boolean;
  bowlerTimedOut: boolean;
  runs: number;
  isWicket: boolean;
  viewerIsBatter: boolean;
  opponentTeamCode: string;
}): string {
  const {
    strategy,
    batterCorrect,
    bowlerCorrect,
    batterTimedOut,
    bowlerTimedOut,
    runs,
    isWicket,
    viewerIsBatter,
    opponentTeamCode,
  } = params;
  const article = strategy === "aggressive" ? "an" : "a";

  if (viewerIsBatter) {
    if (isWicket) {
      if (batterTimedOut && bowlerTimedOut) {
        return `Out! You timed out on ${article} ${strategy} shot. Your opponent timed out.`;
      }
      if (batterTimedOut) {
        return `Out! You timed out playing ${article} ${strategy} shot.`;
      }
      if (bowlerTimedOut) {
        return `Out! You missed ${article} ${strategy} shot. Your opponent timed out.`;
      }
      if (bowlerCorrect) {
        return `Out! You missed ${article} ${strategy} shot and your opponent got it right.`;
      }
      return `Out! You missed ${article} ${strategy} shot.`;
    }

    if (runs === 6) {
      return `Six! Correct answer and your opponent ${bowlerTimedOut ? "timed out" : "missed it"}.`;
    }
    if (runs === 4) {
      return `Four! Correct answer and your opponent ${bowlerTimedOut ? "timed out" : "missed it"}.`;
    }
    if (runs === 0) {
      if (strategy === "defensive" && !batterCorrect && bowlerCorrect) {
        return "Dot ball. Your defensive strategy saved your wicket.";
      }
      if (batterTimedOut) {
        return "Dot ball. You timed out, defensive shot saved your wicket.";
      }
      return `Dot ball. You missed it and your opponent ${bowlerTimedOut ? "timed out" : "missed too"}.`;
    }

    const runLabel = runs === 1 ? "Single" : runs === 2 ? "Two runs" : "Three runs";
    return bowlerCorrect
      ? `${runLabel}! Both players answered correctly (${strategy}).`
      : `${runLabel}! Correct answer and your opponent ${bowlerTimedOut ? "timed out" : "missed it"}.`;
  }

  if (isWicket) {
    if (bowlerTimedOut) {
      return `Wicket! ${opponentTeamCode} missed ${article} ${strategy} shot while you timed out.`;
    }
    if (bowlerCorrect) {
      return `Wicket! You got it right and ${opponentTeamCode} ${batterTimedOut ? "timed out" : "missed it"}.`;
    }
    return `Wicket! ${opponentTeamCode} missed ${article} ${strategy} shot.`;
  }
  if (runs === 6) {
    return `Six! ${opponentTeamCode} answered correctly and you ${bowlerTimedOut ? "timed out" : "missed it"}.`;
  }
  if (runs === 4) {
    return `Four! ${opponentTeamCode} answered correctly and you ${bowlerTimedOut ? "timed out" : "missed it"}.`;
  }
  if (runs === 0) {
    if (strategy === "defensive" && !batterCorrect && bowlerCorrect) {
      return `Dot ball. ${opponentTeamCode}'s defensive strategy saved their wicket.`;
    }
    return `Dot ball! ${opponentTeamCode} ${batterTimedOut ? "timed out" : "missed it"}.`;
  }
  const runLabel = runs === 1 ? "1 run" : `${runs} runs`;
  return bowlerCorrect
    ? `${runLabel}. Both answered correctly (${strategy}).`
    : `${runLabel}. ${opponentTeamCode} answered correctly.`;
}
