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

function buildNumericOptions(correct: number, rng: () => number, spread: number): string[] {
  const values = new Set<number>([correct]);
  const offsets = [
    -spread,
    spread,
    -spread * 2,
    spread * 2,
    -Math.max(1, Math.floor(spread / 2)),
    Math.max(1, Math.floor(spread / 2)),
    10,
    -10,
    1,
    -1,
    2,
    -2,
  ];

  let idx = 0;
  while (values.size < 4 && idx < 40) {
    const baseOffset = offsets[idx % offsets.length] ?? idx + 1;
    const candidate = correct + baseOffset + (idx >= offsets.length ? randInt(rng, -5, 5) : 0);
    if (candidate !== correct && candidate >= 0) {
      values.add(candidate);
    }
    idx += 1;
  }

  let fallback = correct + 1;
  while (values.size < 4) {
    values.add(fallback);
    fallback += 1;
  }

  return Array.from(values).map(String);
}

export function generateMathQuestion(
  difficulty: QuestionDifficulty,
  seed: number = Date.now(),
): QuestionCandidate {
  const rng = seededRandom(seed);
  const kind = randInt(rng, 0, 6);

  if (kind === 0) {
    // Addition
    const [min, max] =
      difficulty === "easy" ? [12, 85] : difficulty === "medium" ? [110, 490] : [350, 1450];
    const a = randInt(rng, min, max);
    const b = randInt(rng, min, max);
    const ans = a + b;
    return {
      text: `What is ${a} + ${b}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, difficulty === "easy" ? 4 : 10),
      correctAnswer: String(ans),
      explanation: `${a} + ${b} = ${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 1) {
    // Subtraction
    const [min, max] =
      difficulty === "easy" ? [25, 95] : difficulty === "medium" ? [150, 650] : [500, 1900];
    const a = randInt(rng, min, max);
    const b = randInt(rng, Math.floor(min / 2), a - 5);
    const ans = a - b;
    return {
      text: `What is ${a} - ${b}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, difficulty === "easy" ? 4 : 10),
      correctAnswer: String(ans),
      explanation: `${a} - ${b} = ${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 2) {
    // Multiplication
    const a =
      difficulty === "easy"
        ? randInt(rng, 3, 12)
        : difficulty === "medium"
          ? randInt(rng, 11, 24)
          : randInt(rng, 16, 39);
    const b =
      difficulty === "easy"
        ? randInt(rng, 4, 12)
        : difficulty === "medium"
          ? randInt(rng, 6, 15)
          : randInt(rng, 11, 25);
    const ans = a * b;
    return {
      text: `What is ${a} × ${b}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, Math.max(4, Math.min(a, b))),
      correctAnswer: String(ans),
      explanation: `${a} × ${b} = ${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 3) {
    // Exact Division
    const divisor =
      difficulty === "easy"
        ? randInt(rng, 2, 12)
        : difficulty === "medium"
          ? randInt(rng, 6, 18)
          : randInt(rng, 12, 27);
    const quotient =
      difficulty === "easy"
        ? randInt(rng, 3, 15)
        : difficulty === "medium"
          ? randInt(rng, 9, 28)
          : randInt(rng, 14, 42);
    const dividend = divisor * quotient;
    return {
      text: `What is ${dividend} ÷ ${divisor}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(quotient, rng, 3),
      correctAnswer: String(quotient),
      explanation: `${dividend} ÷ ${divisor} = ${quotient}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 4) {
    // Percentages
    const choices =
      difficulty === "easy"
        ? [10, 20, 25, 50]
        : difficulty === "medium"
          ? [15, 20, 25, 30, 40, 60, 75]
          : [12, 15, 18, 35, 45, 65, 85];
    const pct = choices[randInt(rng, 0, choices.length - 1)]!;
    const mult = difficulty === "easy" ? randInt(rng, 2, 12) : randInt(rng, 3, 16);
    const base = difficulty === "easy" ? mult * 20 : mult * 100;
    const ans = (pct * base) / 100;
    return {
      text: `What is ${pct}% of ${base}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, Math.max(5, Math.floor(ans * 0.1) || 5)),
      correctAnswer: String(ans),
      explanation: `${pct}% of ${base} = (${pct} × ${base}) / 100 = ${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 5) {
    // Number sequences
    if (difficulty === "easy") {
      const start = randInt(rng, 2, 20);
      const step = randInt(rng, 3, 9);
      const seq = [start, start + step, start + step * 2, start + step * 3];
      const ans = start + step * 4;
      return {
        text: `What comes next in the sequence: ${seq.join(", ")}, ?`,
        category: "Mathematics",
        difficulty,
        options: buildNumericOptions(ans, rng, step),
        correctAnswer: String(ans),
        explanation: `Each term increases by ${step}, so the next term is ${ans}.`,
        sourceKey: "math",
        reviewStatus: "approved",
      };
    }

    if (difficulty === "medium") {
      const start = randInt(rng, 2, 7);
      const ratio = randInt(rng, 2, 3);
      const seq = [start, start * ratio, start * ratio ** 2, start * ratio ** 3];
      const ans = start * ratio ** 4;
      return {
        text: `What comes next in the sequence: ${seq.join(", ")}, ?`,
        category: "Mathematics",
        difficulty,
        options: buildNumericOptions(ans, rng, Math.max(6, Math.floor(ans * 0.1))),
        correctAnswer: String(ans),
        explanation: `Each term is multiplied by ${ratio}, so the next term is ${ans}.`,
        sourceKey: "math",
        reviewStatus: "approved",
      };
    }

    // Hard: n^2 + offset
    const offset = randInt(rng, 1, 9);
    const startN = randInt(rng, 2, 5);
    const seq = [0, 1, 2, 3].map((i) => (startN + i) ** 2 + offset);
    const ans = (startN + 4) ** 2 + offset;
    return {
      text: `What comes next in the sequence: ${seq.join(", ")}, ?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, 4),
      correctAnswer: String(ans),
      explanation: `The pattern is n² + ${offset}; for n=${startN + 4}, the result is ${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  // Basic arithmetic reasoning (cricket-flavoured word problem, pure math)
  const overs = difficulty === "easy" ? randInt(rng, 2, 6) : randInt(rng, 4, 10);
  const runsPerOver = difficulty === "easy" ? randInt(rng, 6, 10) : randInt(rng, 7, 14);
  const bonus = difficulty === "hard" ? randInt(rng, 5, 18) : 0;
  const ans = overs * runsPerOver + bonus;
  const prompt =
    bonus > 0
      ? `A team scores ${runsPerOver} runs per over for ${overs} overs, plus ${bonus} extras. What is the total?`
      : `A team scores ${runsPerOver} runs in each of ${overs} overs. What is the total?`;

  return {
    text: prompt,
    category: "Mathematics",
    difficulty,
    options: buildNumericOptions(ans, rng, Math.max(4, runsPerOver)),
    correctAnswer: String(ans),
    explanation:
      bonus > 0
        ? `(${overs} × ${runsPerOver}) + ${bonus} = ${ans}.`
        : `${overs} × ${runsPerOver} = ${ans}.`,
    sourceKey: "math",
    reviewStatus: "approved",
  };
}

export function generateMathBatch(
  countPerDifficulty: number,
  baseSeed: number = 202601,
): QuestionCandidate[] {
  const results: QuestionCandidate[] = [];
  const difficulties: QuestionDifficulty[] = ["easy", "medium", "hard"];
  let seed = baseSeed;

  for (const diff of difficulties) {
    for (let i = 0; i < countPerDifficulty; i += 1) {
      results.push(generateMathQuestion(diff, seed));
      seed += 97;
    }
  }

  return results;
}
