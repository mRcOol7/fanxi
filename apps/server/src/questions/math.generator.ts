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

function buildNumericOptions(
  correct: number,
  rng: () => number,
  spread: number,
): string[] {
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
    const candidate =
      correct + baseOffset + (idx >= offsets.length ? randInt(rng, -5, 5) : 0);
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
  const kind = randInt(rng, 0, 11);

  if (kind === 0) {
    const [min, max] =
      difficulty === "easy"
        ? [12, 85]
        : difficulty === "medium"
          ? [110, 490]
          : [350, 1850];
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
    const [min, max] =
      difficulty === "easy"
        ? [25, 95]
        : difficulty === "medium"
          ? [150, 650]
          : [500, 2200];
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
    const a =
      difficulty === "easy"
        ? randInt(rng, 3, 12)
        : difficulty === "medium"
          ? randInt(rng, 11, 24)
          : randInt(rng, 16, 45);
    const b =
      difficulty === "easy"
        ? randInt(rng, 4, 12)
        : difficulty === "medium"
          ? randInt(rng, 6, 18)
          : randInt(rng, 12, 29);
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
    const divisor =
      difficulty === "easy"
        ? randInt(rng, 2, 12)
        : difficulty === "medium"
          ? randInt(rng, 6, 19)
          : randInt(rng, 12, 31);
    const quotient =
      difficulty === "easy"
        ? randInt(rng, 3, 18)
        : difficulty === "medium"
          ? randInt(rng, 9, 32)
          : randInt(rng, 15, 48);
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
    const choices =
      difficulty === "easy"
        ? [10, 20, 25, 50]
        : difficulty === "medium"
          ? [15, 20, 25, 30, 40, 60, 75]
          : [12, 15, 18, 35, 45, 65, 85];
    const pct = choices[randInt(rng, 0, choices.length - 1)]!;
    const mult = difficulty === "easy" ? randInt(rng, 2, 15) : randInt(rng, 3, 22);
    const base = difficulty === "easy" ? mult * 20 : mult * 100;
    const ans = (pct * base) / 100;
    return {
      text: `What is ${pct}% of ${base}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(
        ans,
        rng,
        Math.max(5, Math.floor(ans * 0.1) || 5),
      ),
      correctAnswer: String(ans),
      explanation: `${pct}% of ${base} = (${pct} × ${base}) / 100 = ${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 5) {
    if (difficulty === "easy") {
      const start = randInt(rng, 2, 25);
      const step = randInt(rng, 3, 11);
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
      const start = randInt(rng, 2, 9);
      const ratio = randInt(rng, 2, 4);
      const seq = [start, start * ratio, start * ratio ** 2, start * ratio ** 3];
      const ans = start * ratio ** 4;
      return {
        text: `What comes next in the sequence: ${seq.join(", ")}, ?`,
        category: "Mathematics",
        difficulty,
        options: buildNumericOptions(
          ans,
          rng,
          Math.max(6, Math.floor(ans * 0.1)),
        ),
        correctAnswer: String(ans),
        explanation: `Each term is multiplied by ${ratio}, so the next term is ${ans}.`,
        sourceKey: "math",
        reviewStatus: "approved",
      };
    }

    const offset = randInt(rng, 1, 14);
    const startN = randInt(rng, 2, 7);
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

  if (kind === 6) {
    // Simple Interest
    const principal =
      difficulty === "easy"
        ? randInt(rng, 2, 10) * 500
        : difficulty === "medium"
          ? randInt(rng, 4, 20) * 500
          : randInt(rng, 5, 30) * 400;
    const rate =
      difficulty === "easy"
        ? [5, 10][randInt(rng, 0, 1)]!
        : randInt(rng, 4, 12);
    const years = difficulty === "easy" ? randInt(rng, 1, 3) : randInt(rng, 2, 5);
    const ans = (principal * rate * years) / 100;
    return {
      text: `What is the simple interest on ₹${principal} at ${rate}% per annum for ${years} ${years === 1 ? "year" : "years"}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, Math.max(10, Math.floor(ans * 0.1))),
      correctAnswer: String(ans),
      explanation: `SI = (${principal} × ${rate} × ${years}) / 100 = ${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 7) {
    // Speed, Distance, Time
    const speed =
      difficulty === "easy"
        ? randInt(rng, 20, 60)
        : difficulty === "medium"
          ? randInt(rng, 35, 85)
          : randInt(rng, 45, 110);
    const hours =
      difficulty === "easy" ? randInt(rng, 2, 5) : randInt(rng, 3, 8);
    const distance = speed * hours;
    return {
      text: `A train travels at ${speed} km/h for ${hours} hours. How many kilometres does it cover?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(distance, rng, speed),
      correctAnswer: String(distance),
      explanation: `Distance = ${speed} × ${hours} = ${distance} km.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 8) {
    // Rectangle Area or Perimeter
    const l =
      difficulty === "easy"
        ? randInt(rng, 4, 15)
        : difficulty === "medium"
          ? randInt(rng, 12, 28)
          : randInt(rng, 18, 42);
    const w =
      difficulty === "easy"
        ? randInt(rng, 3, 10)
        : difficulty === "medium"
          ? randInt(rng, 8, 19)
          : randInt(rng, 11, 25);
    const isArea = difficulty !== "easy" || randInt(rng, 0, 1) === 1;
    const ans = isArea ? l * w : 2 * (l + w);
    return {
      text: isArea
        ? `What is the area (in sq cm) of a rectangle with length ${l} cm and width ${w} cm?`
        : `What is the perimeter (in cm) of a rectangle with length ${l} cm and width ${w} cm?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, Math.max(4, w)),
      correctAnswer: String(ans),
      explanation: isArea
        ? `Area = ${l} × ${w} = ${ans} sq cm.`
        : `Perimeter = 2 × (${l} + ${w}) = ${ans} cm.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 9) {
    // Average of 3 or 4 numbers
    const count = difficulty === "easy" ? 3 : 4;
    const avg =
      difficulty === "easy"
        ? randInt(rng, 10, 30)
        : difficulty === "medium"
          ? randInt(rng, 25, 65)
          : randInt(rng, 40, 120);
    const d1 = randInt(rng, 2, 8);
    const d2 = randInt(rng, 3, 11);
    const nums =
      count === 3
        ? [avg - d1, avg, avg + d1]
        : [avg - d1, avg - d2, avg + d1, avg + d2];
    return {
      text: `What is the average of ${nums.join(", ")}?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(avg, rng, 3),
      correctAnswer: String(avg),
      explanation: `Sum = ${avg * count}; dividing by ${count} gives ${avg}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  if (kind === 10) {
    // Profit / Discount selling price
    const cost =
      difficulty === "easy"
        ? randInt(rng, 2, 12) * 50
        : randInt(rng, 5, 25) * 40;
    const marginPct =
      difficulty === "easy"
        ? [10, 20, 25][randInt(rng, 0, 2)]!
        : [15, 20, 25, 30][randInt(rng, 0, 3)]!;
    const ans = cost + (cost * marginPct) / 100;
    return {
      text: `An item bought for ₹${cost} is sold at a ${marginPct}% profit. What is the selling price in ₹?`,
      category: "Mathematics",
      difficulty,
      options: buildNumericOptions(ans, rng, Math.max(10, Math.floor(cost * 0.05))),
      correctAnswer: String(ans),
      explanation: `Selling price = ${cost} + ${marginPct}% of ${cost} = ₹${ans}.`,
      sourceKey: "math",
      reviewStatus: "approved",
    };
  }

  // Cricket-flavoured arithmetic
  const overs = difficulty === "easy" ? randInt(rng, 2, 7) : randInt(rng, 4, 15);
  const runsPerOver =
    difficulty === "easy" ? randInt(rng, 5, 11) : randInt(rng, 7, 16);
  const bonus = difficulty === "hard" ? randInt(rng, 4, 24) : 0;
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

export function generateMathDistribution(
  counts: { easy: number; medium: number; hard: number },
  baseSeed: number = 202601,
): QuestionCandidate[] {
  const results: QuestionCandidate[] = [];
  const seen = new Set<string>();
  let seed = baseSeed;

  const entries: Array<[QuestionDifficulty, number]> = [
    ["easy", counts.easy],
    ["medium", counts.medium],
    ["hard", counts.hard],
  ];

  for (const [diff, target] of entries) {
    let added = 0;
    let attempts = 0;
    while (added < target && attempts < target * 20) {
      const q = generateMathQuestion(diff, seed);
      seed += 97;
      attempts += 1;
      if (!seen.has(q.text)) {
        seen.add(q.text);
        results.push(q);
        added += 1;
      }
    }
  }

  return results;
}

export function generateMathBatch(
  countPerDifficulty: number,
  baseSeed: number = 202601,
): QuestionCandidate[] {
  return generateMathDistribution(
    {
      easy: countPerDifficulty,
      medium: countPerDifficulty,
      hard: countPerDifficulty,
    },
    baseSeed,
  );
}
