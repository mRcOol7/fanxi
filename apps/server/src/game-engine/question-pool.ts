import { randomInt } from "crypto";
import type { QuestionDifficulty } from "@prisma/client";
import { prisma } from "../config/database";
import { CRICKET_CATEGORY_NAMES, GENERAL_CATEGORY_NAMES } from "../questions/categories";
import {
  InsufficientQuestionsError,
  type SelectedMatchQuestion,
} from "../questions/selection.service";
import {
  SUPER_OVER_RULES,
  type MatchDifficultyMode,
  type MatchQuestionSet,
} from "./types";

export interface LoadMatchQuestionsOptions {
  category: string;
  difficultyMode: MatchDifficultyMode;
  playerIds?: string[];
  includeSuperOverReserve?: boolean;
}

/**
 * Loads all unique approved questions needed for a full match (12 normal +
 * optional 18 Super Over reserve across up to 3 rounds), enforcing:
 * - Approved questions only
 * - Zero repeated questions or normalized texts within the entire match
 * - Matching category & difficulty positions across both innings
 * - History avoidance for both players
 * - Explicit InsufficientQuestionsError when supply is insufficient
 */
export async function loadMatchQuestionSet(
  options: LoadMatchQuestionsOptions,
): Promise<MatchQuestionSet> {
  const isMixed = options.category === "Mixed";
  const normalSlots: QuestionDifficulty[] =
    options.difficultyMode === "Standard"
      ? ["easy", "easy", "medium", "medium", "medium", "hard"]
      : ["medium", "medium", "hard", "hard", "hard", "hard"];
  const superOverSlots: QuestionDifficulty[] = ["medium", "hard", "hard"];

  const recentIds = new Set<string>();
  if (options.playerIds && options.playerIds.length > 0) {
    const history = await prisma.playerQuestionHistory.findMany({
      where: { playerId: { in: options.playerIds } },
      orderBy: { seenAt: "desc" },
      take: 150,
      select: { questionId: true },
    });
    for (const row of history) {
      recentIds.add(row.questionId);
    }
  }

  const requiredCategoryNames = isMixed
    ? [...GENERAL_CATEGORY_NAMES, ...CRICKET_CATEGORY_NAMES]
    : [options.category];

  const candidates = await prisma.question.findMany({
    where: {
      isActive: true,
      reviewStatus: "approved",
      category: { name: { in: requiredCategoryNames } },
    },
    include: {
      category: { select: { name: true } },
      options: { orderBy: { sortOrder: "asc" } },
    },
  });

  const usedIds = new Set<string>();
  const usedTextHashes = new Set<string>();
  const usedMixedCategories = new Set<string>();
  let lastTemplatePrefix = "";

  const getTemplatePrefix = (text: string): string =>
    text.trim().toLowerCase().split(/\s+/).slice(0, 3).join(" ");

  const pick = (
    difficulty: QuestionDifficulty,
    bucket: "cricket" | "general" | "specific",
  ) => {
    const matching = candidates.filter((q) => {
      if (q.difficulty !== difficulty) return false;
      if (usedIds.has(q.id)) return false;
      if (usedTextHashes.has(q.textHash)) return false;
      if (q.options.length !== 4) return false;
      if (bucket === "cricket") return CRICKET_CATEGORY_NAMES.has(q.category.name);
      if (bucket === "general") return GENERAL_CATEGORY_NAMES.includes(q.category.name);
      return q.category.name === options.category;
    });

    if (matching.length === 0) {
      throw new InsufficientQuestionsError(
        `Insufficient approved ${difficulty} questions for ${bucket === "specific" ? options.category : bucket}.`,
      );
    }

    const fresh = matching.filter((q) => !recentIds.has(q.id));
    let pool = fresh.length > 0 ? fresh : matching;

    // In Mixed general mode, prefer categories not yet used in this match
    if (bucket === "general") {
      const diverseCat = pool.filter((q) => !usedMixedCategories.has(q.category.name));
      if (diverseCat.length > 0) {
        pool = diverseCat;
      }
    }

    // Avoid consecutive identical generator templates
    if (lastTemplatePrefix) {
      const diffTemplate = pool.filter(
        (q) => getTemplatePrefix(q.text) !== lastTemplatePrefix,
      );
      if (diffTemplate.length > 0) {
        pool = diffTemplate;
      }
    }

    const chosen = pool[randomInt(0, pool.length)]!;
    usedIds.add(chosen.id);
    usedTextHashes.add(chosen.textHash);
    if (bucket === "general") {
      usedMixedCategories.add(chosen.category.name);
    }
    lastTemplatePrefix = getTemplatePrefix(chosen.text);
    return chosen;
  };

  const toSelected = (
    q: (typeof candidates)[number],
    inningsNumber: 1 | 2,
    ballNumber: number,
  ): SelectedMatchQuestion => ({
    internalQuestionId: q.id,
    inningsNumber,
    ballNumber,
    category: q.category.name,
    difficulty: q.difficulty,
    language: q.language,
    text: q.text,
    explanation: q.explanation,
    options: q.options.map((opt) => ({
      internalOptionId: opt.id,
      canonicalKey: opt.canonicalKey,
      text: opt.text,
      isCorrect: opt.isCorrect,
    })),
  });

  const normalFirstInnings: SelectedMatchQuestion[] = [];
  const normalSecondInnings: SelectedMatchQuestion[] = [];

  for (let i = 0; i < normalSlots.length; i += 1) {
    const diff = normalSlots[i]!;
    const bucket: "cricket" | "general" | "specific" = isMixed
      ? i === normalSlots.length - 1
        ? "cricket"
        : "general"
      : "specific";
    normalFirstInnings.push(toSelected(pick(diff, bucket), 1, i + 1));
    normalSecondInnings.push(toSelected(pick(diff, bucket), 2, i + 1));
  }

  const superOverRounds: MatchQuestionSet["superOverRounds"] = [];
  if (options.includeSuperOverReserve) {
    for (let r = 0; r < SUPER_OVER_RULES.MAX_ROUNDS; r += 1) {
      const firstInnings: SelectedMatchQuestion[] = [];
      const secondInnings: SelectedMatchQuestion[] = [];
      for (let i = 0; i < superOverSlots.length; i += 1) {
        const diff = superOverSlots[i]!;
        const bucket: "cricket" | "general" | "specific" = isMixed
          ? i === superOverSlots.length - 1
            ? "cricket"
            : "general"
          : "specific";
        firstInnings.push(toSelected(pick(diff, bucket), 1, i + 1));
        secondInnings.push(toSelected(pick(diff, bucket), 2, i + 1));
      }
      superOverRounds.push({ firstInnings, secondInnings });
    }
  }

  return {
    normalFirstInnings,
    normalSecondInnings,
    superOverRounds,
  };
}
