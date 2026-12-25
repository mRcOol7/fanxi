import type { TeamId } from "@/config/teams";
import type { PublicStrategy } from "@/utils/calculators";

export type PreviewRole = "batting" | "bowling";
export type PreviewPhase =
  | "strategy_selection"
  | "question_active"
  | "answer_locked"
  | "delivery_result";

export type AnswerStatus =
  | "thinking"
  | "answer_selected"
  | "answer_locked"
  | "waiting_for_opponent"
  | "both_answered"
  | "timeout"
  | "answer_revealed";

export type SimulatedOpponentOutcome = "correct" | "wrong" | "timeout";

export interface PreviewDeliveryBall {
  ballNumber: number;
  label: string; // "6" | "2" | "W" | "0" | "4" | "-"
}

export interface PreviewDemoQuestion {
  category: string;
  questionText: string;
  options: readonly [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

/**
 * Isolated dev-only demonstration questions (never from ranked DB).
 */
export const PREVIEW_DEMO_QUESTIONS: readonly PreviewDemoQuestion[] = [
  {
    category: "Cricket",
    questionText: "How many legal deliveries are bowled in a standard cricket over?",
    options: ["6 deliveries", "4 deliveries", "5 deliveries", "8 deliveries"],
    correctIndex: 0,
    explanation: "A standard cricket over consists of 6 legal deliveries.",
  },
  {
    category: "IPL",
    questionText: "Which award is presented to the leading run-scorer of an IPL season?",
    options: ["Orange Cap", "Purple Cap", "Golden Bat", "MVP Cap"],
    correctIndex: 0,
    explanation: "The Orange Cap goes to the highest run-scorer of each IPL season.",
  },
  {
    category: "Cricket",
    questionText: "How many stumps stand at each end of a cricket pitch?",
    options: ["2 stumps", "3 stumps", "4 stumps", "5 stumps"],
    correctIndex: 1,
    explanation: "Each wicket consists of 3 vertical stumps topped by 2 bails.",
  },
  {
    category: "IPL",
    questionText: "Which franchise won the inaugural 2008 IPL season?",
    options: [
      "Chennai Super Kings",
      "Mumbai Indians",
      "Rajasthan Royals",
      "Kolkata Knight Riders",
    ],
    correctIndex: 2,
    explanation: "Rajasthan Royals won the inaugural IPL title in 2008.",
  },
  {
    category: "Cricket",
    questionText: "What does LBW stand for in cricket?",
    options: [
      "Line Behind Wicket",
      "Leg Before Wicket",
      "Last Ball Wide",
      "Long Boundary Width",
    ],
    correctIndex: 1,
    explanation: "LBW stands for Leg Before Wicket, a mode of dismissal.",
  },
  {
    category: "IPL",
    questionText: "Which award is presented to the leading wicket-taker of an IPL season?",
    options: ["Orange Cap", "Silver Ball", "Purple Cap", "Wicket Crown"],
    correctIndex: 2,
    explanation: "The Purple Cap is awarded to the top wicket-taker of an IPL season.",
  },
] as const;

export interface GameplayPreviewState {
  role: PreviewRole;
  isChasing: boolean;
  isSuperOver: boolean;
  difficultyMode: "Standard" | "Advanced";
  phase: PreviewPhase;
  answerStatus: AnswerStatus;
  userTeamId: TeamId;
  opponentTeamId: TeamId;
  runs: number;
  wickets: number;
  ballsBowled: number;
  target: number | null;
  defensiveLeft: number;
  selectedStrategy: PublicStrategy;
  strategyTimerSeconds: number;
  questionTimerSeconds: number;
  questionIndex: number;
  lockedOptionIndex: number | null;
  opponentAnswered: boolean;
  opponentOutcome: SimulatedOpponentOutcome;
  resultLabel: string;
  resultSummary: string;
  deliveries: readonly PreviewDeliveryBall[];
}

export const PREVIEW_BASE_STATE: GameplayPreviewState = {
  role: "batting",
  isChasing: false,
  isSuperOver: false,
  difficultyMode: "Standard",
  phase: "question_active",
  answerStatus: "thinking",
  userTeamId: "rcb",
  opponentTeamId: "csk",
  runs: 0,
  wickets: 0,
  ballsBowled: 0,
  target: null,
  defensiveLeft: 2,
  selectedStrategy: "balanced",
  strategyTimerSeconds: 3,
  questionTimerSeconds: 10,
  questionIndex: 0,
  lockedOptionIndex: null,
  opponentAnswered: false,
  opponentOutcome: "wrong",
  resultLabel: "",
  resultSummary: "",
  deliveries: [
    { ballNumber: 1, label: "-" },
    { ballNumber: 2, label: "-" },
    { ballNumber: 3, label: "-" },
    { ballNumber: 4, label: "-" },
    { ballNumber: 5, label: "-" },
    { ballNumber: 6, label: "-" },
  ],
};
