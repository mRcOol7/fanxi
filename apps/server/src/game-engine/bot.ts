import { randomInt } from "crypto";
import type { QuestionDifficulty } from "@prisma/client";
import type { BotDifficulty } from "@fanxi/shared";
import type { BattingStrategy } from "./types";

const BOT_ACCURACY: Record<BotDifficulty, Record<QuestionDifficulty, number>> = {
  beginner: { easy: 0.6, medium: 0.4, hard: 0.25 },
  intermediate: { easy: 0.8, medium: 0.6, hard: 0.4 },
  expert: { easy: 0.95, medium: 0.8, hard: 0.65 },
};

export interface BotPlannedAnswer {
  chosenTempId: string;
  respondAtMs: number;
}

export function planBotAnswer(
  botDifficulty: BotDifficulty,
  questionDifficulty: QuestionDifficulty,
  options: Array<{ tempId: string; isCorrect: boolean }>,
  nowMs: number,
  deadlineMs: number,
): BotPlannedAnswer {
  const probability = BOT_ACCURACY[botDifficulty][questionDifficulty];
  const willAnswerCorrectly = Math.random() < probability;

  const correctOpt = options.find((o) => o.isCorrect);
  const wrongOpts = options.filter((o) => !o.isCorrect);

  const chosen =
    willAnswerCorrectly && correctOpt
      ? correctOpt
      : wrongOpts[randomInt(0, wrongOpts.length)] ?? options[0]!;

  const minDelay = 1200;
  const maxDelay = Math.max(minDelay + 300, deadlineMs - nowMs - 1000);
  const delay = randomInt(minDelay, maxDelay + 1);

  return {
    chosenTempId: chosen.tempId,
    respondAtMs: nowMs + delay,
  };
}

export function chooseBotStrategy(params: {
  botDifficulty: BotDifficulty;
  runsRequired: number | null;
  ballsRemaining: number;
  wicketsRemaining: number;
  defensiveLeft: number;
}): BattingStrategy {
  const { botDifficulty, runsRequired, ballsRemaining, wicketsRemaining, defensiveLeft } =
    params;

  // Protect last wicket when target is modest or setting a score
  if (
    wicketsRemaining === 1 &&
    defensiveLeft > 0 &&
    (runsRequired === null || runsRequired <= ballsRemaining * 2)
  ) {
    return "defensive";
  }

  // High chase pressure -> aggressive
  if (runsRequired !== null && ballsRemaining > 0 && runsRequired > ballsRemaining * 3) {
    return "aggressive";
  }

  // Expert bots attack more when holding both wickets
  if (botDifficulty === "expert" && wicketsRemaining >= 2 && Math.random() < 0.55) {
    return "aggressive";
  }

  if (botDifficulty === "beginner" && defensiveLeft > 0 && Math.random() < 0.35) {
    return "defensive";
  }

  return "balanced";
}
