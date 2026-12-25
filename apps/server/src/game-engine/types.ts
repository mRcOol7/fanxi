import type { PublicDeliveryPayload, PublicDeliveryRevealPayload } from "@fanxi/shared";
import type { SelectedMatchQuestion } from "../questions/selection.service";

export type MatchState =
  | "WAITING"
  | "TOSS"
  | "TOSS_DECISION"
  | "INNINGS_START"
  | "STRATEGY_SELECTION"
  | "QUESTION_ACTIVE"
  | "DELIVERY_CLOSED"
  | "DELIVERY_RESULT"
  | "INNINGS_BREAK"
  | "SUPER_OVER"
  | "MATCH_FINISHED";

export type BattingStrategy = "defensive" | "balanced" | "aggressive";
export type TossChoice = "bat" | "bowl";
export type MatchDifficultyMode = "Standard" | "Advanced";

export interface Clock {
  now(): number;
}

export const DEFAULT_CLOCK: Clock = {
  now: () => Date.now(),
};

export const ENGINE_TIMERS_MS = {
  TOSS_DECISION: 10_000,
  STRATEGY_SELECTION: 3_000,
  STANDARD_QUESTION: 10_000,
  ADVANCED_QUESTION: 15_000,
  SUPER_OVER_QUESTION: 8_000,
} as const;

export const NORMAL_INNINGS_RULES = {
  MAX_BALLS: 6,
  MAX_WICKETS: 2,
  MAX_DEFENSIVE: 2,
} as const;

export const SUPER_OVER_RULES = {
  MAX_ROUNDS: 3,
  MAX_BALLS: 3,
  MAX_WICKETS: 1,
  MAX_DEFENSIVE: 1,
} as const;

export interface DeliveryOutcome {
  runs: number;
  isWicket: boolean;
  isBoundary: boolean;
  isSix: boolean;
  isDot: boolean;
  label: string;
}

export interface BallRecord {
  inningsNumber: 1 | 2;
  superOverRound: number;
  ballNumber: number;
  overNotation: string;
  strategy: BattingStrategy;
  batterCorrect: boolean;
  bowlerCorrect: boolean;
  batterTimedOut: boolean;
  bowlerTimedOut: boolean;
  runs: number;
  isWicket: boolean;
  totalRunsAfter: number;
  totalWicketsAfter: number;
  questionId: string;
}

export interface InningsScorecard {
  inningsNumber: 1 | 2;
  superOverRound: number;
  battingPlayerId: string;
  bowlingPlayerId: string;
  runs: number;
  wickets: number;
  ballsBowled: number;
  maxBalls: number;
  maxWickets: number;
  overNotation: string;
  target: number | null;
  defensiveUsed: number;
  defensiveLimit: number;
  balls: BallRecord[];
}

export interface InningsMetrics {
  runs: number;
  wickets: number;
  ballsBowled: number;
  ballsRemaining: number;
  overNotation: string;
  runsRequired: number | null;
  currentRunRate: number;
  requiredRunRate: number | null;
  maxAchievableScore: number;
}

export interface PlayerMatchStats {
  playerId: string;
  runs: number;
  ballsFaced: number;
  boundaries: number;
  sixes: number;
  wicketsTaken: number;
  dotBalls: number;
  correctAnswers: number;
  incorrectAnswers: number;
  accuracy: number | null;
  strikeRate: number;
  bowlingEconomy: number;
  strategiesUsed: Record<BattingStrategy, number>;
}

export interface MatchResult {
  winnerPlayerId: string | null;
  isDraw: boolean;
  margin: string;
  reason:
    | "chased_target"
    | "defended_target"
    | "super_over_win"
    | "drawn_after_super_overs";
}

export interface DeliveryBroadcast {
  batterPayload: PublicDeliveryPayload;
  bowlerPayload: PublicDeliveryPayload;
  deadlineMs: number;
}

export interface DeliveryRevealResult {
  outcome: DeliveryOutcome;
  ballRecord: BallRecord;
  batterReveal: PublicDeliveryRevealPayload;
  bowlerReveal: PublicDeliveryRevealPayload;
}

export interface MatchQuestionSet {
  normalFirstInnings: SelectedMatchQuestion[];
  normalSecondInnings: SelectedMatchQuestion[];
  superOverRounds: Array<{
    firstInnings: SelectedMatchQuestion[];
    secondInnings: SelectedMatchQuestion[];
  }>;
}
