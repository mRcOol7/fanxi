import { createHash } from "crypto";
import type { QuestionDifficulty, QuestionReviewStatus } from "@prisma/client";

const NAMED_HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#039;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&rsquo;": "’",
  "&lsquo;": "‘",
  "&rdquo;": "”",
  "&ldquo;": "“",
  "&ndash;": "–",
  "&mdash;": "—",
  "&hellip;": "…",
  "&deg;": "°",
  "&times;": "×",
  "&divide;": "÷",
  "&eacute;": "é",
  "&Eacute;": "É",
  "&ouml;": "ö",
  "&uuml;": "ü",
  "&auml;": "ä",
  "&ntilde;": "ñ",
  "&ccedil;": "ç",
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_match, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10)),
    )
    .replace(/&[a-zA-Z0-9#]+;/g, (entity) => NAMED_HTML_ENTITIES[entity] ?? entity);
}

export function cleanText(input: string): string {
  return decodeHtmlEntities(input).replace(/\s+/g, " ").trim();
}

export function normalizeText(input: string): string {
  return cleanText(input)
    .toLowerCase()
    .replace(/['’"`]/g, "")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function computeTextHash(questionText: string): string {
  return createHash("sha256").update(normalizeText(questionText)).digest("hex");
}

/**
 * Duplicate hash based on normalized question text + sorted normalized options,
 * catching exact duplicates even when answer choices are reordered.
 */
export function computeDuplicateHash(questionText: string, options: string[]): string {
  const normQ = normalizeText(questionText);
  const normOpts = options.map(normalizeText).sort().join("|");
  return createHash("sha256").update(`${normQ}::${normOpts}`).digest("hex");
}

export interface QuestionCandidate {
  text: string;
  category: string;
  difficulty: QuestionDifficulty;
  language?: string;
  options: string[];
  correctAnswer: string;
  explanation?: string | null;
  sourceKey: "original" | "math" | "opentdb" | "cricsheet";
  sourceUrl?: string | null;
  license?: string | null;
  reviewStatus?: QuestionReviewStatus;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  normalized?: {
    text: string;
    options: string[];
    correctIndex: number;
    textHash: string;
    duplicateHash: string;
  };
}

export function validateQuestionCandidate(candidate: QuestionCandidate): ValidationResult {
  const text = cleanText(candidate.text ?? "");
  if (text.length < 5) {
    return { valid: false, reason: "Question text too short" };
  }

  if (!Array.isArray(candidate.options) || candidate.options.length !== 4) {
    return { valid: false, reason: "Must have exactly 4 options" };
  }

  const options = candidate.options.map(cleanText);
  if (options.some((opt) => opt.length === 0)) {
    return { valid: false, reason: "Empty option text" };
  }

  const normalizedOptions = options.map(normalizeText);
  if (new Set(normalizedOptions).size !== 4) {
    return { valid: false, reason: "Options must be 4 distinct values" };
  }

  const normCorrect = normalizeText(cleanText(candidate.correctAnswer ?? ""));
  const matchingIndices = normalizedOptions
    .map((opt, idx) => (opt === normCorrect ? idx : -1))
    .filter((idx) => idx !== -1);

  if (matchingIndices.length !== 1) {
    return { valid: false, reason: "Must match exactly one correct option" };
  }

  return {
    valid: true,
    normalized: {
      text,
      options,
      correctIndex: matchingIndices[0]!,
      textHash: computeTextHash(text),
      duplicateHash: computeDuplicateHash(text, options),
    },
  };
}
