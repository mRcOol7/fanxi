import { randomBytes, randomInt } from "crypto";
import type { QuestionDifficulty } from "@prisma/client";
import type {
  PublicDeliveryOption,
  PublicDeliveryPayload,
  PublicDeliveryRevealPayload,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { CRICKET_CATEGORY_NAMES, GENERAL_CATEGORY_NAMES } from "./categories";

export class InsufficientQuestionsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InsufficientQuestionsError";
  }
}

export interface SelectedMatchQuestion {
  internalQuestionId: string;
  inningsNumber: 1 | 2;
  ballNumber: number;
  category: string;
  difficulty: QuestionDifficulty;
  language: string;
  text: string;
  explanation: string | null;
  options: Array<{
    internalOptionId: string;
    canonicalKey: string;
    text: string;
    isCorrect: boolean;
  }>;
}

export interface PlayerDeliveryState {
  deliveryId: string;
  internalQuestionId: string;
  inningsNumber: 1 | 2;
  ballNumber: number;
  category: string;
  difficulty: QuestionDifficulty;
  language: string;
  questionText: string;
  explanation: string | null;
  issuedAt: string;
  shuffledOptions: Array<{
    tempId: string;
    text: string;
    isCorrect: boolean;
  }>;
  correctOptionTempId: string;
  correctAnswerText: string;
}

export interface MatchSelectionOptions {
  category: string; // "Mixed" or a stored category name
  mode: "Standard" | "Advanced" | "SuperOver";
  playerIds?: string[];
  recentHistoryLimit?: number;
}

function getInningsDifficultySlots(
  mode: MatchSelectionOptions["mode"],
): QuestionDifficulty[] {
  if (mode === "Standard") {
    return ["easy", "easy", "medium", "medium", "medium", "hard"];
  }
  if (mode === "Advanced") {
    return ["medium", "medium", "hard", "hard", "hard", "hard"];
  }
  // Super Over: 3 fresh questions per innings (1 medium, 2 hard)
  return ["medium", "hard", "hard"];
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Selects 12 unique questions (6 + 6) for a normal match or 6 unique questions (3 + 3)
 * for a Super Over, matching category & difficulty positions across both innings.
 * Never silently substitutes incompatible questions.
 */
export async function selectMatchQuestions(
  opts: MatchSelectionOptions,
): Promise<{
  firstInnings: SelectedMatchQuestion[];
  secondInnings: SelectedMatchQuestion[];
}> {
  const diffSlots = getInningsDifficultySlots(opts.mode);
  const isMixed = opts.category === "Mixed";
  const cricketSlotIndex = isMixed ? diffSlots.length - 1 : -1;

  // Fetch recent history for both players to avoid repeats when alternatives exist
  const recentIds = new Set<string>();
  if (opts.playerIds && opts.playerIds.length > 0) {
    const historyRows = await prisma.playerQuestionHistory.findMany({
      where: { playerId: { in: opts.playerIds } },
      orderBy: { seenAt: "desc" },
      take: opts.recentHistoryLimit ?? 120,
      select: { questionId: true },
    });
    for (const row of historyRows) {
      recentIds.add(row.questionId);
    }
  }

  const requiredCategoryNames = isMixed
    ? [...GENERAL_CATEGORY_NAMES, ...CRICKET_CATEGORY_NAMES]
    : [opts.category];

  const candidates = await prisma.question.findMany({
    where: {
      isActive: true,
      reviewStatus: "approved",
      category: {
        name: { in: requiredCategoryNames },
      },
    },
    include: {
      category: { select: { name: true } },
      options: { orderBy: { sortOrder: "asc" } },
    },
  });

  const usedQuestionIds = new Set<string>();
  const usedTextHashes = new Set<string>();

  const pickQuestion = (
    difficulty: QuestionDifficulty,
    bucket: "cricket" | "general" | "specific",
  ) => {
    const matching = candidates.filter((q) => {
      if (q.difficulty !== difficulty) return false;
      if (usedQuestionIds.has(q.id)) return false;
      if (usedTextHashes.has(q.textHash)) return false;
      if (q.options.length !== 4) return false;

      if (bucket === "cricket") return CRICKET_CATEGORY_NAMES.has(q.category.name);
      if (bucket === "general") return GENERAL_CATEGORY_NAMES.includes(q.category.name);
      return q.category.name === opts.category;
    });

    if (matching.length === 0) {
      throw new InsufficientQuestionsError(
        `Insufficient approved ${difficulty} questions for ${bucket === "specific" ? opts.category : bucket} bucket.`,
      );
    }

    // Prefer questions not recently seen by either player
    const fresh = matching.filter((q) => !recentIds.has(q.id));
    const pool = fresh.length > 0 ? fresh : matching;
    const chosen = pool[randomInt(0, pool.length)]!;

    usedQuestionIds.add(chosen.id);
    usedTextHashes.add(chosen.textHash);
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

  const firstInnings: SelectedMatchQuestion[] = [];
  const secondInnings: SelectedMatchQuestion[] = [];

  for (let i = 0; i < diffSlots.length; i += 1) {
    const difficulty = diffSlots[i]!;
    const bucket: "cricket" | "general" | "specific" = isMixed
      ? i === cricketSlotIndex
        ? "cricket"
        : "general"
      : "specific";

    firstInnings.push(toSelected(pickQuestion(difficulty, bucket), 1, i + 1));
    secondInnings.push(toSelected(pickQuestion(difficulty, bucket), 2, i + 1));
  }

  return { firstInnings, secondInnings };
}

/**
 * Creates a server-only delivery state with per-player shuffled options and
 * cryptographically random temporary option IDs.
 */
export function createDeliveryState(
  question: SelectedMatchQuestion,
  deliveryId: string = randomBytes(12).toString("base64url"),
): PlayerDeliveryState {
  const shuffled = shuffleArray(question.options).map((opt) => ({
    tempId: `opt_${randomBytes(6).toString("base64url")}`,
    text: opt.text,
    isCorrect: opt.isCorrect,
  }));

  const correct = shuffled.find((o) => o.isCorrect);
  if (!correct) {
    throw new Error("Question integrity error: missing correct option");
  }

  return {
    deliveryId,
    internalQuestionId: question.internalQuestionId,
    inningsNumber: question.inningsNumber,
    ballNumber: question.ballNumber,
    category: question.category,
    difficulty: question.difficulty,
    language: question.language,
    questionText: question.text,
    explanation: question.explanation,
    issuedAt: new Date().toISOString(),
    shuffledOptions: shuffled,
    correctOptionTempId: correct.tempId,
    correctAnswerText: correct.text,
  };
}

/**
 * Explicit allowlist serializer for an active delivery.
 * NEVER includes correct answer, option keys, explanations, or DB IDs.
 */
export function createPublicDeliveryPayload(
  state: PlayerDeliveryState,
): PublicDeliveryPayload {
  const options: PublicDeliveryOption[] = state.shuffledOptions.map((o) => ({
    tempId: o.tempId,
    text: o.text,
  }));

  return {
    deliveryId: state.deliveryId,
    inningsNumber: state.inningsNumber,
    ballNumber: state.ballNumber,
    category: state.category,
    difficulty: state.difficulty,
    language: state.language,
    questionText: state.questionText,
    options,
    issuedAt: state.issuedAt,
  };
}

/**
 * Validates a player's submitted temporary option ID strictly on the server.
 */
export function validateSubmittedAnswer(
  state: PlayerDeliveryState,
  submittedTempId: string | null | undefined,
): { validOption: boolean; isCorrect: boolean } {
  if (!submittedTempId) {
    return { validOption: false, isCorrect: false };
  }
  const match = state.shuffledOptions.find((o) => o.tempId === submittedTempId);
  if (!match) {
    return { validOption: false, isCorrect: false };
  }
  return { validOption: true, isCorrect: match.isCorrect };
}

/**
 * Reveal payload built ONLY after the delivery is closed on the server.
 */
export function createDeliveryRevealPayload(
  state: PlayerDeliveryState,
): PublicDeliveryRevealPayload {
  return {
    deliveryId: state.deliveryId,
    correctOptionTempId: state.correctOptionTempId,
    correctAnswerText: state.correctAnswerText,
    explanation: state.explanation,
  };
}
