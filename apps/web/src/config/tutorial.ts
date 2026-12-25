export interface TutorialQuestion {
  prompt: string;
  options: readonly [string, string, string, string];
  correctAnswer: string;
  explanation: string;
}

export interface TutorialStep {
  id: string;
  title: string;
  summary: string;
  role: "batting" | "bowling" | "overview";
  scoreboard: {
    inningsLabel: string;
    score: string;
    over: string;
    target?: string;
    defensiveLeft: number;
  };
  requiresStrategy?: boolean;
  question?: TutorialQuestion;
  simulatedOpponentCorrect?: boolean;
}

/**
 * Dedicated tutorial-only demonstration items.
 * Excluded from ranked gameplay and database question selection.
 */
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: "scoreboard",
    title: "1. Understand the Scoreboard",
    summary:
      "Each innings is 1 over (6 balls) with 2 wickets in hand. You and your opponent face the exact same question simultaneously.",
    role: "overview",
    scoreboard: {
      inningsLabel: "1st Innings — Batting",
      score: "0/0",
      over: "0.0",
      defensiveLeft: 2,
    },
  },
  {
    id: "strategy-and-bat",
    title: "2. Select Batting Strategy & Answer",
    summary:
      "Before seeing the delivery, the batter locks in a strategy (Defensive, Balanced, or Aggressive). Defensive protects your wicket (max 2 per innings); Aggressive chases 6s.",
    role: "batting",
    scoreboard: {
      inningsLabel: "1st Innings — Ball 1",
      score: "0/0",
      over: "0.0",
      defensiveLeft: 2,
    },
    requiresStrategy: true,
    simulatedOpponentCorrect: false,
    question: {
      prompt: "Demo Question: How many legal balls make up a standard cricket over?",
      options: ["6", "4", "5", "8"],
      correctAnswer: "6",
      explanation: "A standard over has 6 legal deliveries.",
    },
  },
  {
    id: "scoring-explained",
    title: "3. How Scoring Works",
    summary:
      "Runs depend on both answers and your chosen strategy. Speed never changes runs — accuracy and strategy decide the outcome. Timeouts count as incorrect.",
    role: "overview",
    scoreboard: {
      inningsLabel: "1st Innings — After Ball 1",
      score: "4/0",
      over: "0.1",
      defensiveLeft: 2,
    },
  },
  {
    id: "bowl-wicket",
    title: "4. Take a Wicket While Bowling",
    summary:
      "When bowling, answering correctly puts pressure on the batter. If the batter misses on Balanced or Aggressive, you take a wicket!",
    role: "bowling",
    scoreboard: {
      inningsLabel: "2nd Innings — Bowling",
      score: "10/1",
      over: "0.4",
      target: "Target 16",
      defensiveLeft: 1,
    },
    simulatedOpponentCorrect: false,
    question: {
      prompt: "Demo Question: What does 'LBW' stand for in cricket?",
      options: [
        "Leg Before Wicket",
        "Line Behind Wicket",
        "Last Ball Wide",
        "Long Boundary Width",
      ],
      correctAnswer: "Leg Before Wicket",
      explanation: "Correct! Answering right while the batter misses on Aggressive takes a wicket.",
    },
  },
  {
    id: "final-ball-chase",
    title: "5. Complete a Final-Ball Chase",
    summary:
      "You need 4 runs off the final ball (0.5 -> 1.0) with 1 wicket left. Pick Balanced or Aggressive and answer right to win the match!",
    role: "batting",
    scoreboard: {
      inningsLabel: "2nd Innings — Final Ball",
      score: "12/1",
      over: "0.5",
      target: "Target 16 (Need 4)",
      defensiveLeft: 0,
    },
    requiresStrategy: true,
    simulatedOpponentCorrect: false,
    question: {
      prompt: "Demo Question: Which award is given to the leading run-scorer of an IPL season?",
      options: ["Orange Cap", "Purple Cap", "Golden Bat", "MVP Cap"],
      correctAnswer: "Orange Cap",
      explanation: "The Orange Cap goes to the highest run-scorer of an IPL season.",
    },
  },
] as const;
