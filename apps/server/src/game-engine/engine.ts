import { randomInt } from "crypto";
import {
  createDeliveryRevealPayload,
  createDeliveryState,
  createPublicDeliveryPayload,
  validateSubmittedAnswer,
  type PlayerDeliveryState,
  type SelectedMatchQuestion,
} from "../questions/selection.service";
import { calculateDeliveryOutcome, computeInningsMetrics, formatOverNotation } from "./scoring";
import {
  DEFAULT_CLOCK,
  ENGINE_TIMERS_MS,
  NORMAL_INNINGS_RULES,
  SUPER_OVER_RULES,
  type BallRecord,
  type BattingStrategy,
  type Clock,
  type DeliveryBroadcast,
  type DeliveryRevealResult,
  type InningsMetrics,
  type InningsScorecard,
  type MatchDifficultyMode,
  type MatchQuestionSet,
  type MatchResult,
  type MatchState,
  type PlayerMatchStats,
  type TossChoice,
} from "./types";

export class InvalidMatchActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidMatchActionError";
  }
}

interface InternalPlayerStats {
  playerId: string;
  runs: number;
  ballsFaced: number;
  boundaries: number;
  sixes: number;
  wicketsTaken: number;
  dotBalls: number;
  runsConceded: number;
  ballsBowled: number;
  correctAnswers: number;
  incorrectAnswers: number;
  strategiesUsed: Record<BattingStrategy, number>;
}

function createEmptyStats(playerId: string): InternalPlayerStats {
  return {
    playerId,
    runs: 0,
    ballsFaced: 0,
    boundaries: 0,
    sixes: 0,
    wicketsTaken: 0,
    dotBalls: 0,
    runsConceded: 0,
    ballsBowled: 0,
    correctAnswers: 0,
    incorrectAnswers: 0,
    strategiesUsed: {
      defensive: 0,
      balanced: 0,
      aggressive: 0,
    },
  };
}

function toPublicPlayerStats(s: InternalPlayerStats): PlayerMatchStats {
  const totalAnswers = s.correctAnswers + s.incorrectAnswers;
  const accuracy =
    totalAnswers > 0 ? Math.round((s.correctAnswers / totalAnswers) * 100) : null;
  const strikeRate =
    s.ballsFaced > 0 ? Number(((s.runs / s.ballsFaced) * 100).toFixed(2)) : 0;
  const oversBowled = s.ballsBowled / 6;
  const bowlingEconomy =
    oversBowled > 0 ? Number((s.runsConceded / oversBowled).toFixed(2)) : 0;

  return {
    playerId: s.playerId,
    runs: s.runs,
    ballsFaced: s.ballsFaced,
    boundaries: s.boundaries,
    sixes: s.sixes,
    wicketsTaken: s.wicketsTaken,
    dotBalls: s.dotBalls,
    correctAnswers: s.correctAnswers,
    incorrectAnswers: s.incorrectAnswers,
    accuracy,
    strikeRate,
    bowlingEconomy,
    strategiesUsed: { ...s.strategiesUsed },
  };
}

interface AnswerSubmission {
  isCorrect: boolean;
  timedOut: boolean;
}

export interface BrainCricketMatchConfig {
  matchId: string;
  player1Id: string;
  player2Id: string;
  difficultyMode: MatchDifficultyMode;
  questionSet: MatchQuestionSet;
  clock?: Clock;
}

export class BrainCricketMatch {
  public readonly matchId: string;
  public readonly player1Id: string;
  public readonly player2Id: string;
  public readonly difficultyMode: MatchDifficultyMode;

  private readonly clock: Clock;
  private readonly questionSet: MatchQuestionSet;

  private state: MatchState = "WAITING";
  private tossWinnerId: string | null = null;
  private tossDecisionDeadlineMs: number | null = null;
  private firstInningsBatterId: string | null = null;
  private firstInningsBowlerId: string | null = null;

  private currentInnings: InningsScorecard | null = null;
  private completedNormalInnings: InningsScorecard[] = [];
  private completedSuperOverInnings: InningsScorecard[] = [];
  private superOverRound = 0;

  private strategyDeadlineMs: number | null = null;
  private selectedStrategy: BattingStrategy | null = null;
  private preselectedStrategy: BattingStrategy = "balanced";

  private questionDeadlineMs: number | null = null;
  private batterDelivery: PlayerDeliveryState | null = null;
  private bowlerDelivery: PlayerDeliveryState | null = null;
  private batterSubmission: AnswerSubmission | null = null;
  private bowlerSubmission: AnswerSubmission | null = null;
  private settledDeliveryIds = new Set<string>();

  private normalStats: Map<string, InternalPlayerStats>;
  private superOverStats: Map<string, InternalPlayerStats>;
  private matchResult: MatchResult | null = null;

  constructor(config: BrainCricketMatchConfig) {
    if (config.player1Id === config.player2Id) {
      throw new InvalidMatchActionError("Match requires two distinct players");
    }
    this.matchId = config.matchId;
    this.player1Id = config.player1Id;
    this.player2Id = config.player2Id;
    this.difficultyMode = config.difficultyMode;
    this.questionSet = config.questionSet;
    this.clock = config.clock ?? DEFAULT_CLOCK;

    this.normalStats = new Map([
      [this.player1Id, createEmptyStats(this.player1Id)],
      [this.player2Id, createEmptyStats(this.player2Id)],
    ]);
    this.superOverStats = new Map([
      [this.player1Id, createEmptyStats(this.player1Id)],
      [this.player2Id, createEmptyStats(this.player2Id)],
    ]);
  }

  public getState(): MatchState {
    return this.state;
  }

  public getTossWinnerId(): string | null {
    return this.tossWinnerId;
  }

  public getCurrentInnings(): InningsScorecard | null {
    return this.currentInnings ? { ...this.currentInnings, balls: [...this.currentInnings.balls] } : null;
  }

  public getCurrentMetrics(): InningsMetrics | null {
    return this.currentInnings ? computeInningsMetrics(this.currentInnings) : null;
  }

  public getCompletedNormalInnings(): InningsScorecard[] {
    return this.completedNormalInnings.map((i) => ({ ...i, balls: [...i.balls] }));
  }

  public getCompletedSuperOverInnings(): InningsScorecard[] {
    return this.completedSuperOverInnings.map((i) => ({ ...i, balls: [...i.balls] }));
  }

  public getSuperOverRound(): number {
    return this.superOverRound;
  }

  public getResult(): MatchResult | null {
    return this.matchResult;
  }

  public getNormalStats(playerId: string): PlayerMatchStats {
    const s = this.normalStats.get(playerId);
    if (!s) throw new InvalidMatchActionError("Unknown player");
    return toPublicPlayerStats(s);
  }

  public getSuperOverStats(playerId: string): PlayerMatchStats {
    const s = this.superOverStats.get(playerId);
    if (!s) throw new InvalidMatchActionError("Unknown player");
    return toPublicPlayerStats(s);
  }

  /**
   * WAITING -> TOSS -> TOSS_DECISION
   */
  public startToss(forcedWinnerIndex?: 0 | 1): {
    tossWinnerId: string;
    deadlineMs: number;
  } {
    this.assertState("WAITING");
    this.state = "TOSS";

    const winnerIdx = forcedWinnerIndex ?? randomInt(0, 2);
    this.tossWinnerId = winnerIdx === 0 ? this.player1Id : this.player2Id;
    this.tossDecisionDeadlineMs = this.clock.now() + ENGINE_TIMERS_MS.TOSS_DECISION;
    this.state = "TOSS_DECISION";

    return {
      tossWinnerId: this.tossWinnerId,
      deadlineMs: this.tossDecisionDeadlineMs,
    };
  }

  /**
   * TOSS_DECISION -> INNINGS_START
   */
  public submitTossDecision(playerId: string, choice: TossChoice): void {
    this.assertState("TOSS_DECISION");
    if (playerId !== this.tossWinnerId) {
      throw new InvalidMatchActionError("Only the toss winner can choose");
    }
    if (this.tossDecisionDeadlineMs !== null && this.clock.now() > this.tossDecisionDeadlineMs) {
      throw new InvalidMatchActionError("Toss decision deadline expired");
    }

    const otherId = this.getOpponentId(playerId);
    if (choice === "bat") {
      this.firstInningsBatterId = playerId;
      this.firstInningsBowlerId = otherId;
    } else {
      this.firstInningsBatterId = otherId;
      this.firstInningsBowlerId = playerId;
    }

    this.state = "INNINGS_START";
  }

  public resolveTossTimeout(): void {
    this.assertState("TOSS_DECISION");
    if (this.tossDecisionDeadlineMs !== null && this.clock.now() < this.tossDecisionDeadlineMs) {
      throw new InvalidMatchActionError("Toss decision deadline has not expired yet");
    }
    const winnerId = this.tossWinnerId!;
    this.firstInningsBatterId = winnerId;
    this.firstInningsBowlerId = this.getOpponentId(winnerId);
    this.state = "INNINGS_START";
  }

  /**
   * INNINGS_START -> STRATEGY_SELECTION (or INNINGS_BREAK -> INNINGS_START -> STRATEGY_SELECTION)
   */
  public startInnings(): { strategyDeadlineMs: number } {
    if (this.state === "INNINGS_BREAK") {
      this.state = "INNINGS_START";
    } else if (this.state === "SUPER_OVER") {
      this.state = "INNINGS_START";
    }
    this.assertState("INNINGS_START");

    const isSuperOver = this.superOverRound > 0;

    if (!this.currentInnings) {
      // Normal Innings 1
      this.preselectedStrategy = "balanced";
      this.currentInnings = {
        inningsNumber: 1,
        superOverRound: 0,
        battingPlayerId: this.firstInningsBatterId!,
        bowlingPlayerId: this.firstInningsBowlerId!,
        runs: 0,
        wickets: 0,
        ballsBowled: 0,
        maxBalls: NORMAL_INNINGS_RULES.MAX_BALLS,
        maxWickets: NORMAL_INNINGS_RULES.MAX_WICKETS,
        overNotation: "0.0",
        target: null,
        defensiveUsed: 0,
        defensiveLimit: NORMAL_INNINGS_RULES.MAX_DEFENSIVE,
        balls: [],
      };
    } else if (this.currentInnings.inningsNumber === 1) {
      // Transition to Innings 2 (normal or current Super Over)
      this.preselectedStrategy = "balanced";
      const prev = this.currentInnings;
      this.currentInnings = {
        inningsNumber: 2,
        superOverRound: this.superOverRound,
        battingPlayerId: prev.bowlingPlayerId,
        bowlingPlayerId: prev.battingPlayerId,
        runs: 0,
        wickets: 0,
        ballsBowled: 0,
        maxBalls: isSuperOver ? SUPER_OVER_RULES.MAX_BALLS : NORMAL_INNINGS_RULES.MAX_BALLS,
        maxWickets: isSuperOver ? SUPER_OVER_RULES.MAX_WICKETS : NORMAL_INNINGS_RULES.MAX_WICKETS,
        overNotation: "0.0",
        target: prev.runs + 1,
        defensiveUsed: 0,
        defensiveLimit: isSuperOver
          ? SUPER_OVER_RULES.MAX_DEFENSIVE
          : NORMAL_INNINGS_RULES.MAX_DEFENSIVE,
        balls: [],
      };
    } else {
      // Starting 1st innings of a new Super Over round (alternate batting order!)
      this.preselectedStrategy = "balanced";
      const prevSecondInnings = this.currentInnings;
      this.currentInnings = {
        inningsNumber: 1,
        superOverRound: this.superOverRound,
        battingPlayerId: prevSecondInnings.battingPlayerId,
        bowlingPlayerId: prevSecondInnings.bowlingPlayerId,
        runs: 0,
        wickets: 0,
        ballsBowled: 0,
        maxBalls: SUPER_OVER_RULES.MAX_BALLS,
        maxWickets: SUPER_OVER_RULES.MAX_WICKETS,
        overNotation: "0.0",
        target: null,
        defensiveUsed: 0,
        defensiveLimit: SUPER_OVER_RULES.MAX_DEFENSIVE,
        balls: [],
      };
    }

    return this.enterStrategySelection();
  }

  public getPreselectedStrategy(): BattingStrategy {
    const innings = this.currentInnings;
    if (
      innings &&
      this.preselectedStrategy === "defensive" &&
      innings.defensiveUsed >= innings.defensiveLimit
    ) {
      return "balanced";
    }
    return this.preselectedStrategy;
  }

  private enterStrategySelection(): { strategyDeadlineMs: number } {
    this.selectedStrategy = null;
    this.preselectedStrategy = this.getPreselectedStrategy();
    this.strategyDeadlineMs = this.clock.now() + ENGINE_TIMERS_MS.STRATEGY_SELECTION;
    this.state = "STRATEGY_SELECTION";
    return { strategyDeadlineMs: this.strategyDeadlineMs };
  }

  /**
   * STRATEGY_SELECTION -> QUESTION_ACTIVE
   */
  public selectStrategy(playerId: string, strategy: BattingStrategy): DeliveryBroadcast {
    this.assertState("STRATEGY_SELECTION");
    const innings = this.currentInnings!;
    if (playerId !== innings.battingPlayerId) {
      throw new InvalidMatchActionError("Only the batter can select batting strategy");
    }
    if (this.selectedStrategy !== null) {
      throw new InvalidMatchActionError("Strategy already locked for this delivery");
    }
    if (this.strategyDeadlineMs !== null && this.clock.now() > this.strategyDeadlineMs) {
      throw new InvalidMatchActionError("Strategy selection deadline expired");
    }
    if (strategy === "defensive" && innings.defensiveUsed >= innings.defensiveLimit) {
      throw new InvalidMatchActionError(
        `Defensive strategy limit (${innings.defensiveLimit}) reached for this innings`,
      );
    }

    this.selectedStrategy = strategy;
    this.preselectedStrategy = strategy;
    if (strategy === "defensive") {
      innings.defensiveUsed += 1;
    }

    return this.activateNextQuestion();
  }

  public resolveStrategyTimeout(): DeliveryBroadcast {
    this.assertState("STRATEGY_SELECTION");
    if (this.strategyDeadlineMs !== null && this.clock.now() < this.strategyDeadlineMs) {
      throw new InvalidMatchActionError("Strategy deadline has not expired yet");
    }
    const chosen = this.getPreselectedStrategy();
    this.selectedStrategy = chosen;
    this.preselectedStrategy = chosen;
    const innings = this.currentInnings;
    if (chosen === "defensive" && innings && innings.defensiveUsed < innings.defensiveLimit) {
      innings.defensiveUsed += 1;
    }
    return this.activateNextQuestion();
  }

  private activateNextQuestion(): DeliveryBroadcast {
    const innings = this.currentInnings!;
    const question = this.getQuestionForBall(
      innings.superOverRound,
      innings.inningsNumber,
      innings.ballsBowled,
    );

    const deliveryId = `${this.matchId}_so${innings.superOverRound}_i${innings.inningsNumber}_b${innings.ballsBowled + 1}`;
    this.batterDelivery = createDeliveryState(question, deliveryId);
    this.bowlerDelivery = createDeliveryState(question, deliveryId);
    this.batterSubmission = null;
    this.bowlerSubmission = null;

    const timerMs =
      innings.superOverRound > 0
        ? ENGINE_TIMERS_MS.SUPER_OVER_QUESTION
        : this.difficultyMode === "Advanced"
          ? ENGINE_TIMERS_MS.ADVANCED_QUESTION
          : ENGINE_TIMERS_MS.STANDARD_QUESTION;

    this.questionDeadlineMs = this.clock.now() + timerMs;
    this.state = "QUESTION_ACTIVE";

    return {
      batterPayload: createPublicDeliveryPayload(this.batterDelivery),
      bowlerPayload: createPublicDeliveryPayload(this.bowlerDelivery),
      deadlineMs: this.questionDeadlineMs,
    };
  }

  private getQuestionForBall(
    superOverRound: number,
    inningsNumber: 1 | 2,
    ballIndex: number,
  ): SelectedMatchQuestion {
    if (superOverRound === 0) {
      const list =
        inningsNumber === 1
          ? this.questionSet.normalFirstInnings
          : this.questionSet.normalSecondInnings;
      const q = list[ballIndex];
      if (!q) throw new InvalidMatchActionError("Missing normal innings question");
      return q;
    }

    const round = this.questionSet.superOverRounds[superOverRound - 1];
    if (!round) {
      throw new InvalidMatchActionError(`Missing Super Over round ${superOverRound} questions`);
    }
    const list = inningsNumber === 1 ? round.firstInnings : round.secondInnings;
    const q = list[ballIndex];
    if (!q) throw new InvalidMatchActionError("Missing Super Over question");
    return q;
  }

  /**
   * QUESTION_ACTIVE -> (if both answered) DELIVERY_CLOSED -> DELIVERY_RESULT
   */
  public submitAnswer(
    playerId: string,
    submittedTempId: string,
  ): { settled: boolean; reveal?: DeliveryRevealResult } {
    this.assertState("QUESTION_ACTIVE");
    const innings = this.currentInnings!;

    if (this.questionDeadlineMs !== null && this.clock.now() > this.questionDeadlineMs) {
      throw new InvalidMatchActionError("Question answer deadline expired");
    }

    if (playerId === innings.battingPlayerId) {
      if (this.batterSubmission !== null) {
        throw new InvalidMatchActionError("Duplicate answer submission from batter");
      }
      const check = validateSubmittedAnswer(this.batterDelivery!, submittedTempId);
      if (!check.validOption) {
        throw new InvalidMatchActionError("Invalid option identifier");
      }
      this.batterSubmission = { isCorrect: check.isCorrect, timedOut: false };
    } else if (playerId === innings.bowlingPlayerId) {
      if (this.bowlerSubmission !== null) {
        throw new InvalidMatchActionError("Duplicate answer submission from bowler");
      }
      const check = validateSubmittedAnswer(this.bowlerDelivery!, submittedTempId);
      if (!check.validOption) {
        throw new InvalidMatchActionError("Invalid option identifier");
      }
      this.bowlerSubmission = { isCorrect: check.isCorrect, timedOut: false };
    } else {
      throw new InvalidMatchActionError("Player is not part of this match");
    }

    if (this.batterSubmission !== null && this.bowlerSubmission !== null) {
      return { settled: true, reveal: this.settleCurrentDelivery() };
    }

    return { settled: false };
  }

  /**
   * Settles QUESTION_ACTIVE when deadline expires; missing answers count as incorrect.
   */
  public resolveQuestionTimeout(): DeliveryRevealResult {
    this.assertState("QUESTION_ACTIVE");
    if (this.questionDeadlineMs !== null && this.clock.now() < this.questionDeadlineMs) {
      throw new InvalidMatchActionError("Question deadline has not expired yet");
    }

    if (this.batterSubmission === null) {
      this.batterSubmission = { isCorrect: false, timedOut: true };
    }
    if (this.bowlerSubmission === null) {
      this.bowlerSubmission = { isCorrect: false, timedOut: true };
    }

    return this.settleCurrentDelivery();
  }

  private settleCurrentDelivery(): DeliveryRevealResult {
    this.assertState("QUESTION_ACTIVE");
    const deliveryId = this.batterDelivery!.deliveryId;
    if (this.settledDeliveryIds.has(deliveryId)) {
      throw new InvalidMatchActionError("Duplicate delivery settlement rejected");
    }
    this.settledDeliveryIds.add(deliveryId);
    this.state = "DELIVERY_CLOSED";

    const innings = this.currentInnings!;
    const strategy = this.selectedStrategy ?? "balanced";
    const batterCorrect = this.batterSubmission!.isCorrect;
    const bowlerCorrect = this.bowlerSubmission!.isCorrect;

    const outcome = calculateDeliveryOutcome(batterCorrect, bowlerCorrect, strategy);

    innings.ballsBowled += 1;
    innings.runs += outcome.runs;
    if (outcome.isWicket) {
      innings.wickets += 1;
    }
    innings.overNotation = formatOverNotation(innings.ballsBowled);

    const ballRecord: BallRecord = {
      inningsNumber: innings.inningsNumber,
      superOverRound: innings.superOverRound,
      ballNumber: innings.ballsBowled,
      overNotation: innings.overNotation,
      strategy,
      batterCorrect,
      bowlerCorrect,
      batterTimedOut: this.batterSubmission!.timedOut,
      bowlerTimedOut: this.bowlerSubmission!.timedOut,
      runs: outcome.runs,
      isWicket: outcome.isWicket,
      totalRunsAfter: innings.runs,
      totalWicketsAfter: innings.wickets,
      questionId: this.batterDelivery!.internalQuestionId,
    };
    innings.balls.push(ballRecord);

    // Update separate Normal vs Super Over stats
    const statsMap = innings.superOverRound > 0 ? this.superOverStats : this.normalStats;
    const batterStats = statsMap.get(innings.battingPlayerId)!;
    const bowlerStats = statsMap.get(innings.bowlingPlayerId)!;

    batterStats.runs += outcome.runs;
    batterStats.ballsFaced += 1;
    if (outcome.isBoundary) batterStats.boundaries += 1;
    if (outcome.isSix) batterStats.sixes += 1;
    if (batterCorrect) batterStats.correctAnswers += 1;
    else batterStats.incorrectAnswers += 1;
    batterStats.strategiesUsed[strategy] += 1;

    bowlerStats.ballsBowled += 1;
    bowlerStats.runsConceded += outcome.runs;
    if (outcome.isWicket) bowlerStats.wicketsTaken += 1;
    if (outcome.isDot) bowlerStats.dotBalls += 1;
    if (bowlerCorrect) bowlerStats.correctAnswers += 1;
    else bowlerStats.incorrectAnswers += 1;

    this.state = "DELIVERY_RESULT";

    return {
      outcome,
      ballRecord,
      batterReveal: createDeliveryRevealPayload(this.batterDelivery!),
      bowlerReveal: createDeliveryRevealPayload(this.bowlerDelivery!),
    };
  }

  /**
   * DELIVERY_RESULT -> STRATEGY_SELECTION | INNINGS_BREAK | SUPER_OVER | MATCH_FINISHED
   */
  public advanceAfterDelivery(): MatchState {
    this.assertState("DELIVERY_RESULT");
    const innings = this.currentInnings!;

    const chaseWon = innings.target !== null && innings.runs >= innings.target;
    const inningsEnded =
      chaseWon ||
      innings.ballsBowled >= innings.maxBalls ||
      innings.wickets >= innings.maxWickets;

    if (!inningsEnded) {
      this.enterStrategySelection();
      return this.state;
    }

    // Archive completed innings
    const snapshot: InningsScorecard = {
      ...innings,
      balls: [...innings.balls],
    };
    if (innings.superOverRound === 0) {
      this.completedNormalInnings.push(snapshot);
    } else {
      this.completedSuperOverInnings.push(snapshot);
    }

    if (innings.inningsNumber === 1) {
      this.state = "INNINGS_BREAK";
      return this.state;
    }

    // Innings 2 ended: determine result or Super Over
    const target = innings.target!;
    if (innings.runs >= target) {
      const wicketsRemaining = innings.maxWickets - innings.wickets;
      this.matchResult = {
        winnerPlayerId: innings.battingPlayerId,
        isDraw: false,
        margin: `by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? "" : "s"}`,
        reason: innings.superOverRound > 0 ? "super_over_win" : "chased_target",
      };
      this.state = "MATCH_FINISHED";
      return this.state;
    }

    const firstInningsRuns = target - 1;
    if (innings.runs < firstInningsRuns) {
      const runMargin = firstInningsRuns - innings.runs;
      this.matchResult = {
        winnerPlayerId: innings.bowlingPlayerId,
        isDraw: false,
        margin: `by ${runMargin} run${runMargin === 1 ? "" : "s"}`,
        reason: innings.superOverRound > 0 ? "super_over_win" : "defended_target",
      };
      this.state = "MATCH_FINISHED";
      return this.state;
    }

    // Equal completed scores -> Super Over (max 3 rounds)
    if (this.superOverRound < SUPER_OVER_RULES.MAX_ROUNDS) {
      this.superOverRound += 1;
      this.state = "SUPER_OVER";
      return this.state;
    }

    this.matchResult = {
      winnerPlayerId: null,
      isDraw: true,
      margin: "Match drawn after 3 Super Overs",
      reason: "drawn_after_super_overs",
    };
    this.state = "MATCH_FINISHED";
    return this.state;
  }

  private getOpponentId(playerId: string): string {
    return playerId === this.player1Id ? this.player2Id : this.player1Id;
  }

  private assertState(expected: MatchState): void {
    if (this.state !== expected) {
      throw new InvalidMatchActionError(
        `Invalid state transition: expected ${expected}, got ${this.state}`,
      );
    }
  }
}
