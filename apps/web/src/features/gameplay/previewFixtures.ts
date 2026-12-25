import type { TeamId } from "@/config/teams";
import type { PublicStrategy } from "@/utils/calculators";

export type PreviewRole = "batting" | "bowling";
export type PreviewPhase =
  | "strategy_selection"
  | "question_active"
  | "answer_locked"
  | "delivery_result";

export interface PreviewDeliveryBall {
  ballNumber: number;
  label: string; // "6" | "2" | "W" | "0" | "4" | "-"
}

export interface GameplayPreviewState {
  role: PreviewRole;
  isChasing: boolean;
  phase: PreviewPhase;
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
  category: string;
  questionText: string;
  options: readonly string[];
  lockedOptionIndex: number | null;
  opponentAnswered: boolean;
  resultLabel: string;
  resultSummary: string;
  deliveries: readonly PreviewDeliveryBall[];
}

export const PREVIEW_BASE_STATE: GameplayPreviewState = {
  role: "batting",
  isChasing: false,
  phase: "question_active",
  userTeamId: "csk",
  opponentTeamId: "mi",
  runs: 12,
  wickets: 1,
  ballsBowled: 4,
  target: null,
  defensiveLeft: 1,
  selectedStrategy: "balanced",
  strategyTimerSeconds: 3,
  questionTimerSeconds: 7,
  category: "Cricket",
  questionText:
    "Preview Question: How many legal deliveries are bowled in a standard cricket over?",
  options: ["6 deliveries", "4 deliveries", "5 deliveries", "8 deliveries"],
  lockedOptionIndex: null,
  opponentAnswered: false,
  resultLabel: "4 Runs",
  resultSummary: "Balanced shot beat the bowler for a boundary.",
  deliveries: [
    { ballNumber: 1, label: "6" },
    { ballNumber: 2, label: "2" },
    { ballNumber: 3, label: "W" },
    { ballNumber: 4, label: "4" },
    { ballNumber: 5, label: "-" },
    { ballNumber: 6, label: "-" },
  ],
};
