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

function uniqueNumericOptions(
  correct: number,
  rng: () => number,
  step = 2,
): string[] {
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
  const kind = randInt(rng, 0, 7);

  if (kind === 0) {
    const startIdx = randInt(rng, 0, 6);
    const offset =
      difficulty === "easy"
        ? randInt(rng, 2, 15)
        : difficulty === "medium"
          ? randInt(rng, 16, 65)
          : randInt(rng, 70, 240);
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
    const wordsByDiff: Record<QuestionDifficulty, string[]> = {
      easy: [
        "BAT", "RUN", "SIX", "CAP", "WIN", "OUT", "BOWL", "TEAM", "BALL", "HIT",
        "PAD", "NET", "CUP", "FAN", "TOP", "ACE", "LEG", "ARM", "DAY", "SUN",
      ],
      medium: [
        "PITCH", "SCORE", "CHASE", "OVER", "GUARD", "FIELD", "CATCH", "DRIVE",
        "SWEEP", "YORK", "GLOVE", "BAILS", "CREASE", "STUMP", "DERBY", "RIVAL",
      ],
      hard: [
        "WICKET", "CRICKET", "STRIKER", "INNINGS", "BOUNDARY", "CAPTAIN",
        "STADIUM", "SPINNER", "ALLROUND", "OPENER", "SEAMER", "PAVILION",
      ],
    };
    const list = wordsByDiff[difficulty];
    const word = list[randInt(rng, 0, list.length - 1)]!;
    const multiplier = difficulty === "hard" ? randInt(rng, 2, 3) : 1;
    const sum =
      word.split("").reduce((acc, ch) => acc + (ch.charCodeAt(0) - 64), 0) *
      multiplier;
    const prompt =
      multiplier === 1
        ? `If A = 1, B = 2, ..., Z = 26, what is the sum of the letter values in '${word}'?`
        : `If each letter value (A=1..Z=26) is multiplied by ${multiplier}, what is the total value of '${word}'?`;

    return {
      text: prompt,
      category: "Reasoning",
      difficulty,
      options: uniqueNumericOptions(sum, rng, difficulty === "easy" ? 2 : 5),
      correctAnswer: String(sum),
      explanation: `Summing the alphabet positions${multiplier > 1 ? ` × ${multiplier}` : ""} gives ${sum}.`,
      sourceKey: "original",
      reviewStatus: "approved",
    };
  }

  if (kind === 2) {
    if (difficulty === "easy") {
      const a = randInt(rng, 3, 25);
      const d = randInt(rng, 2, 11);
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

    const start = randInt(rng, 2, 18);
    const baseDiff =
      difficulty === "medium" ? randInt(rng, 2, 7) : randInt(rng, 4, 12);
    const inc = difficulty === "medium" ? randInt(rng, 2, 3) : randInt(rng, 3, 5);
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

  if (kind === 3) {
    // Ranking / position puzzle
    const total =
      difficulty === "easy"
        ? randInt(rng, 12, 28)
        : difficulty === "medium"
          ? randInt(rng, 29, 65)
          : randInt(rng, 66, 150);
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

  if (kind === 4) {
    // Number analogy A : B :: C : ?
    const a = randInt(rng, 2, 12);
    const mult =
      difficulty === "easy"
        ? randInt(rng, 2, 4)
        : difficulty === "medium"
          ? randInt(rng, 3, 6)
          : randInt(rng, 4, 9);
    const add = difficulty === "hard" ? randInt(rng, 2, 9) : 0;
    const b = a * mult + add;
    const c = randInt(rng, a + 2, a + 10);
    const ans = c * mult + add;
    return {
      text: `Complete the analogy: ${a} : ${b} :: ${c} : ?`,
      category: "Reasoning",
      difficulty,
      options: uniqueNumericOptions(ans, rng, Math.max(2, mult)),
      correctAnswer: String(ans),
      explanation:
        add > 0
          ? `Rule is (n × ${mult}) + ${add}, so ${c} maps to ${ans}.`
          : `Rule is n × ${mult}, so ${c} maps to ${ans}.`,
      sourceKey: "original",
      reviewStatus: "approved",
    };
  }

  if (kind === 5) {
    // Net direction & distance (North/South, East/West)
    const north = randInt(rng, 5, 25);
    const south = randInt(rng, 1, north - 1);
    const east =
      difficulty === "easy" ? 0 : randInt(rng, 3, 12);
    // Use Pythagorean triples for hard 2D distance, or 1D for easy/medium
    if (difficulty === "hard") {
      const triples: Array<[number, number, number]> = [
        [3, 4, 5],
        [5, 12, 13],
        [6, 8, 10],
        [8, 15, 17],
        [9, 12, 15],
      ];
      const [dx, dy, hyp] = triples[randInt(rng, 0, triples.length - 1)]!;
      const scale = randInt(rng, 1, 3);
      const nStep = dy * scale;
      const eStep = dx * scale;
      const ans = hyp * scale;
      return {
        text: `A runner walks ${nStep} m North and then ${eStep} m East. What is the shortest distance (in m) from the starting point?`,
        category: "Reasoning",
        difficulty,
        options: uniqueNumericOptions(ans, rng, 2),
        correctAnswer: String(ans),
        explanation: `By Pythagoras theorem, √(${nStep}² + ${eStep}²) = ${ans} m.`,
        sourceKey: "original",
        reviewStatus: "approved",
      };
    }

    const net = north - south + east;
    return {
      text:
        east > 0
          ? `A fielder runs ${north} m North, turns back ${south} m South, and then moves ${east} m North again. How many metres North of the start are they?`
          : `A fielder runs ${north} m North and then ${south} m South. How many metres from the start are they?`,
      category: "Reasoning",
      difficulty,
      options: uniqueNumericOptions(net, rng, 2),
      correctAnswer: String(net),
      explanation: `Net displacement = ${north} - ${south}${east > 0 ? ` + ${east}` : ""} = ${net} m.`,
      sourceKey: "original",
      reviewStatus: "approved",
    };
  }

  if (kind === 6) {
    // Elapsed minutes / clock reasoning
    const startHour = randInt(rng, 1, 9);
    const addMins =
      difficulty === "easy"
        ? randInt(rng, 2, 5) * 15
        : difficulty === "medium"
          ? randInt(rng, 4, 11) * 15
          : randInt(rng, 5, 18) * 20;
    const totalMins = startHour * 60 + addMins;
    const endHour = ((Math.floor(totalMins / 60) - 1) % 12) + 1;
    const endMin = totalMins % 60;
    const fmt = (h: number, m: number) =>
      `${h}:${String(m).padStart(2, "0")}`;
    const ans = fmt(endHour, endMin);
    const opts = [
      ans,
      fmt(((endHour % 12) + 1), endMin),
      fmt(endHour, (endMin + 15) % 60),
      fmt(endHour === 1 ? 12 : endHour - 1, endMin),
    ];
    return {
      text: `If a match begins at ${startHour}:00 and lasts ${addMins} minutes, what time does it end?`,
      category: "Reasoning",
      difficulty,
      options: Array.from(new Set(opts)),
      correctAnswer: ans,
      explanation: `${addMins} minutes after ${startHour}:00 is ${ans}.`,
      sourceKey: "original",
      reviewStatus: "approved",
    };
  }

  // Age difference / sum puzzle
  const younger =
    difficulty === "easy"
      ? randInt(rng, 8, 18)
      : difficulty === "medium"
        ? randInt(rng, 12, 26)
        : randInt(rng, 14, 34);
  const diff = randInt(rng, 3, 14);
  const older = younger + diff;
  const sum = younger + older;
  return {
    text: `Two teammates have ages summing to ${sum} years, and one is ${diff} years older than the other. How old is the older player?`,
    category: "Reasoning",
    difficulty,
    options: uniqueNumericOptions(older, rng, 2),
    correctAnswer: String(older),
    explanation: `Older = (${sum} + ${diff}) / 2 = ${older} years.`,
    sourceKey: "original",
    reviewStatus: "approved",
  };
}

export function generateReasoningDistribution(
  counts: { easy: number; medium: number; hard: number },
  baseSeed: number = 505101,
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
      const q = generateReasoningQuestion(diff, seed);
      seed += 131;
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

export function generateReasoningBatch(
  countPerDifficulty: number,
  baseSeed: number = 505101,
): QuestionCandidate[] {
  return generateReasoningDistribution(
    {
      easy: countPerDifficulty,
      medium: countPerDifficulty,
      hard: countPerDifficulty,
    },
    baseSeed,
  );
}
