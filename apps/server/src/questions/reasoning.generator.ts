import type { QuestionDifficulty } from "@prisma/client";
import type { QuestionCandidate } from "./text";

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function uniqueNumericOptions(correct: number, rng: () => number, step = 2): string[] {
  const set = new Set<number>([correct]);
  const offsets = [-step, step, -step * 2, step * 2, -1, 1, 3, -3, 5, -5];
  let idx = 0;
  while (set.size < 4 && idx < offsets.length) {
    const val = correct + offsets[idx]!;
    if (val >= 0 && val !== correct) set.add(val);
    idx += 1;
  }
  let fallback = correct + 1;
  while (set.size < 4) {
    set.add(fallback);
    fallback += 1;
  }
  return Array.from(set).map(String);
}

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function generateReasoningQuestion(
  difficulty: QuestionDifficulty,
  seed: number,
): QuestionCandidate {
  const rng = seededRandom(seed);
  const kind = randInt(rng, 0, 3);

  if (kind === 0) {
    // Day of week offset
    const startIdx = randInt(rng, 0, 6);
    const offset =
      difficulty === "easy"
        ? randInt(rng, 2, 10)
        : difficulty === "medium"
          ? randInt(rng, 12, 35)
          : randInt(rng, 40, 120);
    const ansDay = DAYS[(startIdx + offset) % 7]!;
    const distractors = DAYS.filter((d) => d !== ansDay).slice(0, 3);
    return {
      text: `If today is ${DAYS[startIdx]}, what day of the week will it be in ${offset} days?`,
      category: "Reasoning",
      difficulty,
      options: [ansDay, ...distractors],
      correctAnswer: ansDay,
      explanation: `${offset} mod 7 = ${offset % 7}; ${offset % 7} days after ${DAYS[startIdx]} is ${ansDay}.`,
      sourceKey: "original",
      reviewStatus: "approved",
    };
  }

  if (kind === 1) {
    // Letter-position code sum (A=1..Z=26)
    const wordsByDiff: Record<QuestionDifficulty, string[]> = {
      easy: ["BAT", "RUN", "SIX", "CAP", "WIN", "OUT", "BOWL", "TEAM", "BALL", "HIT"],
      medium: ["PITCH", "SCORE", "CHASE", "OVER", "GUARD", "FIELD", "CATCH", "DRIVE", "SWEEP", "YORK"],
      hard: ["WICKET", "CRICKET", "STRIKER", "INNINGS", "BOUNDARY", "CAPTAIN", "STADIUM", "SPINNER"],
    };
    const list = wordsByDiff[difficulty];
    const word = list[randInt(rng, 0, list.length - 1)]!;
    const multiplier = difficulty === "hard" ? 2 : 1;
    const sum =
      word.split("").reduce((acc, ch) => acc + (ch.charCodeAt(0) - 64), 0) * multiplier;
    const prompt =
      multiplier === 1
        ? `If A = 1, B = 2, ..., Z = 26, what is the sum of the letter values in '${word}'?`
        : `If A = 2, B = 4, ..., Z = 52 (each letter is doubled), what is the value of '${word}'?`;

    return {
      text: prompt,
      category: "Reasoning",
      difficulty,
      options: uniqueNumericOptions(sum, rng, difficulty === "easy" ? 2 : 4),
      correctAnswer: String(sum),
      explanation: `Summing the alphabet positions${multiplier === 2 ? " doubled" : ""} gives ${sum}.`,
      sourceKey: "original",
      reviewStatus: "approved",
    };
  }

  if (kind === 2) {
    // Alternating / difference-increasing sequence
    if (difficulty === "easy") {
      const a = randInt(rng, 3, 15);
      const d = randInt(rng, 2, 7);
      const seq = [a, a + d, a + d * 2, a + d * 3];
      const ans = a + d * 4;
      return {
        text: `Find the missing next number in the series: ${seq.join(", ")}, ?`,
        category: "Reasoning",
        difficulty,
        options: uniqueNumericOptions(ans, rng, d),
        correctAnswer: String(ans),
        explanation: `Each number increases by ${d}, giving ${ans}.`,
        sourceKey: "original",
        reviewStatus: "approved",
      };
    }

    const start = randInt(rng, 2, 12);
    const baseDiff = difficulty === "medium" ? randInt(rng, 2, 5) : randInt(rng, 4, 9);
    const inc = difficulty === "medium" ? 2 : 3;
    const seq = [start];
    for (let i = 0; i < 3; i += 1) {
      seq.push(seq[i]! + baseDiff + i * inc);
    }
    const ans = seq[3]! + baseDiff + 3 * inc;
    return {
      text: `Find the next number in the pattern: ${seq.join(", ")}, ?`,
      category: "Reasoning",
      difficulty,
      options: uniqueNumericOptions(ans, rng, 3),
      correctAnswer: String(ans),
      explanation: `Differences increase by ${inc} each step, so the next term is ${ans}.`,
      sourceKey: "original",
      reviewStatus: "approved",
    };
  }

  // Ranking / position puzzle
  const total =
    difficulty === "easy"
      ? randInt(rng, 12, 25)
      : difficulty === "medium"
        ? randInt(rng, 26, 55)
        : randInt(rng, 60, 120);
  const fromTop = randInt(rng, 3, Math.floor(total / 2));
  const fromBottom = total - fromTop + 1;
  return {
    text: `In a line of ${total} players, a player is ${fromTop}th from the front. What is their position from the back?`,
    category: "Reasoning",
    difficulty,
    options: uniqueNumericOptions(fromBottom, rng, 1),
    correctAnswer: String(fromBottom),
    explanation: `Position from back = ${total} - ${fromTop} + 1 = ${fromBottom}.`,
    sourceKey: "original",
    reviewStatus: "approved",
  };
}

export function generateReasoningBatch(
  countPerDifficulty: number,
  baseSeed: number = 505101,
): QuestionCandidate[] {
  const results: QuestionCandidate[] = [];
  const difficulties: QuestionDifficulty[] = ["easy", "medium", "hard"];
  let seed = baseSeed;

  for (const diff of difficulties) {
    for (let i = 0; i < countPerDifficulty; i += 1) {
      results.push(generateReasoningQuestion(diff, seed));
      seed += 131;
    }
  }

  return results;
}
