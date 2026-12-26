import { randomBytes, randomInt, randomUUID } from "crypto";
import type {
  BatBowlChoice,
  CoinSide,
  MultiplayerCompletedBall,
  MultiplayerCompletionReason,
  MultiplayerDeliveryPublicState,
  MultiplayerInningsPlayerStats,
  MultiplayerInningsSummary,
  MultiplayerMatchPhase,
  MultiplayerMatchStatePayload,
  MultiplayerOutcomePreset,
  MultiplayerRematchState,
  PlayerMatchRatingChange,
  PracticeTeamScorecard,
  TeamMatchContribution,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { ensureRedisConnected, redis } from "../config/redis";
import {
  buildViewerDeliveryCommentary,
  calculateDeliveryOutcome,
  formatOverNotation,
  loadMatchQuestionSet,
  type BattingStrategy,
  type MatchQuestionSet,
} from "../game-engine";
import {
  createDeliveryRevealPayload,
  createDeliveryState,
  createPublicDeliveryPayload,
  validateSubmittedAnswer,
  type PlayerDeliveryState,
  type SelectedMatchQuestion,
} from "../questions/selection.service";
import { registerReportableDelivery } from "../questions/report.service";
import {
  getPlayerCategoryRatingValue,
  settleRankedMatchRatings,
} from "../rankings/rating.service";
import { settleTeamRatings } from "../rankings/team-rating.service";
import {
  broadcastFanLeaderboardUpdated,
  broadcastTeamLeaderboardUpdated,
} from "../sockets";
import {
  recordFastCorrectCheck,
  recordIntentionalForfeitCheck,
  recordRankedPairingCheck,
} from "../services/fair-play.service";

const ROOM_TTL_SECONDS = 600;
const INTRO_DURATION_MS = 3000;
const TOSS_CALL_DURATION_MS = 5000;
const COIN_SPIN_DURATION_MS = 1500;
const BAT_BOWL_DECISION_DURATION_MS = 10000;
const FIRST_INNINGS_INTRO_MS = 2000;
const INNINGS_BREAK_MS = 5000;
const SUPER_OVER_INTRO_MS = 3000;
const STRATEGY_DURATION_MS = 3000;
const ANIMATION_LEAD_MS = 100;
const BAT_IMPACT_MS = 1520;
const WICKET_IMPACT_MS = 1600;
const RESULT_DISPLAY_MS = 2600;
const PRE_START_DISCONNECT_GRACE_MS = 5000;
const ACTIVE_RECONNECT_GRACE_MS = 15000;

const ROOMS_SET_KEY = "fanxi:mm:rooms";
const REMATCH_SET_KEY = "fanxi:mm:rematches";
const ACTIVE_MATCHES_SET_KEY = "fanxi:active_matches";
const REMATCH_TTL_MS = 15_000;

function rematchKey(matchId: string): string {
  return `fanxi:mm:rematch:${matchId}`;
}

function roomKey(matchId: string): string {
  return `fanxi:mm:room:${matchId}`;
}

function questionsKey(matchId: string): string {
  return `fanxi:mm:questions:${matchId}`;
}

function activeMatchPlayerKey(playerId: string): string {
  return `fanxi:active_match:${playerId}`;
}

function matchRecordKey(matchId: string): string {
  return `fanxi:mm:match:${matchId}`;
}

function emptyPlayerStats(): MultiplayerInningsPlayerStats {
  return {
    runs: 0,
    ballsFaced: 0,
    fours: 0,
    sixes: 0,
    dotBalls: 0,
    wicketsTaken: 0,
    runsConceded: 0,
    ballsBowled: 0,
    correctAnswers: 0,
    incorrectAnswers: 0,
    timeouts: 0,
  };
}

export interface RoomPlayer {
  playerId: string;
  teamCode: string;
  rating: number;
  ready: boolean;
  disconnectedAtMs: number | null;
  reconnectDeadlineAtMs: number | null;
}

interface InternalPendingOutcome {
  runs: number;
  isWicket: boolean;
  isBoundary: boolean;
  isSix: boolean;
  isDot: boolean;
  label: string;
  preset: MultiplayerOutcomePreset;
  batterCorrect: boolean;
  bowlerCorrect: boolean;
  batterTimedOut: boolean;
  bowlerTimedOut: boolean;
  commentary: string;
}

interface InternalActiveDelivery {
  deliveryId: string;
  ballNumber: number;
  preselectedStrategy: BattingStrategy;
  selectedStrategy: BattingStrategy | null;
  questionA: PlayerDeliveryState | null;
  questionB: PlayerDeliveryState | null;
  answerA: { optionTempId: string; isCorrect: boolean } | null;
  answerB: { optionTempId: string; isCorrect: boolean } | null;
  timedOutA: boolean;
  timedOutB: boolean;
  animationStartAtMs: number | null;
  revealAtMs: number | null;
  pendingOutcome: InternalPendingOutcome | null;
  revealed: boolean;
}

export interface InternalCompletedBallRecord {
  ballNumber: number;
  overNotation: string;
  category: string;
  questionId: string | null;
  questionText: string;
  strategy: "Defensive" | "Balanced" | "Aggressive";
  batterRole: "A" | "B";
  bowlerRole: "A" | "B";
  outcomeA: "Correct" | "Wrong" | "Timeout";
  outcomeB: "Correct" | "Wrong" | "Timeout";
  selectedA: string | null;
  selectedB: string | null;
  correctAnswer: string;
  explanation: string | null;
  runs: number;
  isWicket: boolean;
  resultLabel: string;
  updatedScore: string;
}

export interface InternalInningsRecord {
  number: 1 | 2;
  superOverRound: number;
  maxBalls: number;
  maxWickets: number;
  battingRole: "A" | "B";
  bowlingRole: "A" | "B";
  runs: number;
  wickets: number;
  ballsBowled: number;
  ballsRemaining: number;
  wicketsRemaining: number;
  defensiveLeft: number;
  lastStrategy: BattingStrategy;
  target: number | null;
  deliveries: string[];
  statsA: MultiplayerInningsPlayerStats;
  statsB: MultiplayerInningsPlayerStats;
  strategiesA: { defensive: number; balanced: number; aggressive: number };
  strategiesB: { defensive: number; balanced: number; aggressive: number };
  ballRecords: InternalCompletedBallRecord[];
}

export interface MultiplayerRoomRecord {
  matchId: string;
  matchType: "random" | "rematch" | "friend";
  friendOrigin?: boolean;
  rankedEligible: boolean;
  phase: MultiplayerMatchPhase;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  createdAtMs: number;
  phaseDeadlineAtMs: number | null;
  playerA: RoomPlayer;
  playerB: RoomPlayer;
  toss: {
    callerRole: "A" | "B";
    calledSide: CoinSide | null;
    coinResult: CoinSide | null;
    winnerRole: "A" | "B" | null;
    animationStartAtMs: number | null;
    decisionDeadlineAtMs: number | null;
    decision: BatBowlChoice | null;
  } | null;
  normalFirstBattingRole: "A" | "B" | null;
  innings: InternalInningsRecord | null;
  completedInnings: Array<{
    label: string;
    inningsNumber: 1 | 2;
    superOverRound: number;
    battingRole?: "A" | "B";
    battingTeamCode: string;
    bowlingTeamCode: string;
    runs: number;
    wickets: number;
    ballsBowled: number;
    overs: string;
    fours: number;
    sixes: number;
    target: number | null;
    statsA: MultiplayerInningsPlayerStats;
    statsB: MultiplayerInningsPlayerStats;
    strategiesA: { defensive: number; balanced: number; aggressive: number };
    strategiesB: { defensive: number; balanced: number; aggressive: number };
    ballRecords: InternalCompletedBallRecord[];
  }>;
  usedQuestionIds: string[];
  activeDelivery: InternalActiveDelivery | null;
  finalResult: {
    winnerRole: "A" | "B" | null;
    winnerTeamCode: string | null;
    headline: string;
    reason:
      | "chased_target"
      | "defended_target"
      | "super_over_win"
      | "drawn_after_super_overs"
      | "forfeit"
      | "abandoned"
      | "server_error";
    completionReason: MultiplayerCompletionReason;
    forfeitedByRole: "A" | "B" | null;
    winnerRatingMultiplier: number;
    loserRatingMultiplier: number;
    ratingChanges?: {
      A: PlayerMatchRatingChange | null;
      B: PlayerMatchRatingChange | null;
    } | null;
    teamContribution?: {
      A: TeamMatchContribution | null;
      B: TeamMatchContribution | null;
    } | null;
  } | null;
  cancellationReason: string | null;
}

const matchLocks = new Map<string, Promise<unknown>>();

async function withMatchLock<T>(matchId: string, fn: () => Promise<T>): Promise<T> {
  const prev = matchLocks.get(matchId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  matchLocks.set(matchId, next);
  try {
    return await next;
  } finally {
    if (matchLocks.get(matchId) === next) {
      matchLocks.delete(matchId);
    }
  }
}

async function getRoom(matchId: string): Promise<MultiplayerRoomRecord | null> {
  await ensureRedisConnected();
  const raw = await redis.get(roomKey(matchId));
  if (!raw) return null;
  return JSON.parse(raw) as MultiplayerRoomRecord;
}

async function saveRoom(room: MultiplayerRoomRecord): Promise<void> {
  await redis
    .multi()
    .set(roomKey(room.matchId), JSON.stringify(room), "EX", ROOM_TTL_SECONDS)
    .sadd(ROOMS_SET_KEY, room.matchId)
    .exec();
}

async function getMatchQuestions(matchId: string): Promise<MatchQuestionSet | null> {
  const raw = await redis.get(questionsKey(matchId));
  if (!raw) return null;
  return JSON.parse(raw) as MatchQuestionSet;
}

async function saveMatchQuestions(
  matchId: string,
  set: MatchQuestionSet,
): Promise<void> {
  await redis.set(questionsKey(matchId), JSON.stringify(set), "EX", ROOM_TTL_SECONDS);
}

async function releaseRoomReservations(room: MultiplayerRoomRecord): Promise<void> {
  await redis
    .multi()
    .del(activeMatchPlayerKey(room.playerA.playerId))
    .del(activeMatchPlayerKey(room.playerB.playerId))
    .del(matchRecordKey(room.matchId))
    .del(questionsKey(room.matchId))
    .srem(ACTIVE_MATCHES_SET_KEY, room.matchId)
    .srem(ROOMS_SET_KEY, room.matchId)
    .exec();
}

function getPlayerRole(room: MultiplayerRoomRecord, playerId: string): "A" | "B" | null {
  if (room.playerA.playerId === playerId) return "A";
  if (room.playerB.playerId === playerId) return "B";
  return null;
}

function teamForRole(room: MultiplayerRoomRecord, role: "A" | "B"): string {
  return role === "A" ? room.playerA.teamCode : room.playerB.teamCode;
}

function mapOutcomeToPreset(runs: number, isWicket: boolean): MultiplayerOutcomePreset {
  if (isWicket) return "wicket";
  if (runs === 6) return "six";
  if (runs === 4) return "four";
  if (runs === 3) return "triple";
  if (runs === 2) return "double";
  if (runs === 1) return "single";
  return "dot";
}

function buildDeliveryCommentary(
  strategy: BattingStrategy,
  batterCorrect: boolean,
  bowlerCorrect: boolean,
  runs: number,
  isWicket: boolean,
): string {
  return buildViewerDeliveryCommentary({
    strategy,
    batterCorrect,
    bowlerCorrect,
    batterTimedOut: false,
    bowlerTimedOut: false,
    runs,
    isWicket,
    viewerIsBatter: true,
    opponentTeamCode: "Opponent",
  });
}

function createInningsRecord(params: {
  number: 1 | 2;
  superOverRound: number;
  battingRole: "A" | "B";
  bowlingRole: "A" | "B";
  target: number | null;
}): InternalInningsRecord {
  const isSuperOver = params.superOverRound > 0;
  const maxBalls = isSuperOver ? 3 : 6;
  const maxWickets = isSuperOver ? 1 : 2;
  const defensiveLeft = isSuperOver ? 1 : 2;

  return {
    number: params.number,
    superOverRound: params.superOverRound,
    maxBalls,
    maxWickets,
    battingRole: params.battingRole,
    bowlingRole: params.bowlingRole,
    runs: 0,
    wickets: 0,
    ballsBowled: 0,
    ballsRemaining: maxBalls,
    wicketsRemaining: maxWickets,
    defensiveLeft,
    lastStrategy: "balanced",
    target: params.target,
    deliveries: Array.from({ length: maxBalls }, () => "-"),
    statsA: emptyPlayerStats(),
    statsB: emptyPlayerStats(),
    strategiesA: { defensive: 0, balanced: 0, aggressive: 0 },
    strategiesB: { defensive: 0, balanced: 0, aggressive: 0 },
    ballRecords: [],
  };
}

function summarizeInnings(
  room: MultiplayerRoomRecord,
  inn: InternalInningsRecord,
): MultiplayerRoomRecord["completedInnings"][number] {
  const batterStats = inn.battingRole === "A" ? inn.statsA : inn.statsB;
  const label =
    inn.superOverRound > 0
      ? `Super Over ${inn.superOverRound} — ${inn.number === 1 ? "1st" : "2nd"} Innings`
      : inn.number === 1
        ? "1st Innings"
        : "2nd Innings";

  return {
    label,
    inningsNumber: inn.number,
    superOverRound: inn.superOverRound,
    battingRole: inn.battingRole,
    battingTeamCode: teamForRole(room, inn.battingRole),
    bowlingTeamCode: teamForRole(room, inn.bowlingRole),
    runs: inn.runs,
    wickets: inn.wickets,
    ballsBowled: inn.ballsBowled,
    overs: formatOverNotation(inn.ballsBowled),
    fours: batterStats.fours,
    sixes: batterStats.sixes,
    target: inn.target,
    statsA: { ...inn.statsA },
    statsB: { ...inn.statsB },
    strategiesA: { ...inn.strategiesA },
    strategiesB: { ...inn.strategiesB },
    ballRecords: [...inn.ballRecords],
  };
}

function resolveCoinFlip(
  room: MultiplayerRoomRecord,
  calledSide: CoinSide,
  now: number,
): void {
  if (!room.toss || room.toss.coinResult !== null) return;
  const coinResult: CoinSide = randomInt(2) === 0 ? "heads" : "tails";
  const callerRole = room.toss.callerRole;
  const otherRole: "A" | "B" = callerRole === "A" ? "B" : "A";
  const winnerRole = coinResult === calledSide ? callerRole : otherRole;

  room.toss.calledSide = calledSide;
  room.toss.coinResult = coinResult;
  room.toss.winnerRole = winnerRole;
  room.toss.animationStartAtMs = now;
  room.toss.decisionDeadlineAtMs =
    now + COIN_SPIN_DURATION_MS + BAT_BOWL_DECISION_DURATION_MS;
  room.phase = "COIN_SPIN";
  room.phaseDeadlineAtMs = now + COIN_SPIN_DURATION_MS;
}

async function finalizeTossDecision(
  room: MultiplayerRoomRecord,
  choice: BatBowlChoice,
  now: number,
): Promise<void> {
  if (!room.toss || !room.toss.winnerRole || room.toss.decision !== null) return;

  const questionSet = await loadMatchQuestionSet({
    category: room.category,
    difficultyMode: room.difficultyMode,
    playerIds: [room.playerA.playerId, room.playerB.playerId],
    includeSuperOverReserve: true,
  });
  await saveMatchQuestions(room.matchId, questionSet);

  const winnerRole = room.toss.winnerRole;
  const otherRole: "A" | "B" = winnerRole === "A" ? "B" : "A";
  const battingRole = choice === "bat" ? winnerRole : otherRole;
  const bowlingRole = battingRole === "A" ? "B" : "A";

  room.toss.decision = choice;
  room.normalFirstBattingRole = battingRole;
  room.phase = "FIRST_INNINGS_READY";
  room.phaseDeadlineAtMs = now + FIRST_INNINGS_INTRO_MS;
  room.innings = createInningsRecord({
    number: 1,
    superOverRound: 0,
    battingRole,
    bowlingRole,
    target: null,
  });
  room.activeDelivery = null;
}

function startStrategySelection(room: MultiplayerRoomRecord, now: number): void {
  if (!room.innings) return;
  const ballNumber = room.innings.ballsBowled + 1;
  const prev = room.innings.lastStrategy ?? "balanced";
  const preselected: BattingStrategy =
    prev === "defensive" && room.innings.defensiveLeft <= 0 ? "balanced" : prev;
  room.innings.lastStrategy = preselected;
  room.phase = "STRATEGY_SELECTION";
  room.phaseDeadlineAtMs = now + STRATEGY_DURATION_MS;
  room.activeDelivery = {
    deliveryId: randomBytes(12).toString("base64url"),
    ballNumber,
    preselectedStrategy: preselected,
    selectedStrategy: null,
    questionA: null,
    questionB: null,
    answerA: null,
    answerB: null,
    timedOutA: false,
    timedOutB: false,
    animationStartAtMs: null,
    revealAtMs: null,
    pendingOutcome: null,
    revealed: false,
  };
}

function getQuestionForCurrentBall(
  qSet: MatchQuestionSet,
  inn: InternalInningsRecord,
  ballNumber: number,
): SelectedMatchQuestion | undefined {
  if (inn.superOverRound === 0) {
    return inn.number === 1
      ? qSet.normalFirstInnings[ballNumber - 1]
      : qSet.normalSecondInnings[ballNumber - 1];
  }
  const round = qSet.superOverRounds[inn.superOverRound - 1];
  if (!round) return undefined;
  return inn.number === 1
    ? round.firstInnings[ballNumber - 1]
    : round.secondInnings[ballNumber - 1];
}

function getQuestionDurationMs(room: MultiplayerRoomRecord): number {
  if (room.innings && room.innings.superOverRound > 0) return 8000;
  return room.difficultyMode === "Advanced" ? 15_000 : 10_000;
}

async function lockStrategyAndDeliverQuestion(
  room: MultiplayerRoomRecord,
  strategy: BattingStrategy,
  now: number,
): Promise<void> {
  if (!room.innings || !room.activeDelivery) return;
  if (room.activeDelivery.selectedStrategy !== null) return;

  const chosenStrategy: BattingStrategy =
    strategy === "defensive" && room.innings.defensiveLeft <= 0
      ? "balanced"
      : strategy;

  if (chosenStrategy === "defensive") {
    room.innings.defensiveLeft -= 1;
  }
  room.innings.lastStrategy = chosenStrategy;

  const qSet = await getMatchQuestions(room.matchId);
  if (!qSet) throw new Error("Match question bank unavailable.");

  const question = getQuestionForCurrentBall(
    qSet,
    room.innings,
    room.activeDelivery.ballNumber,
  );
  if (!question) throw new Error("No question available for current ball.");

  const deliveryId = room.activeDelivery.deliveryId;
  room.activeDelivery.selectedStrategy = chosenStrategy;
  room.activeDelivery.questionA = createDeliveryState(question, deliveryId);
  room.activeDelivery.questionB = createDeliveryState(question, deliveryId);
  room.usedQuestionIds.push(question.internalQuestionId);

  room.phase = "QUESTION_ACTIVE";
  room.phaseDeadlineAtMs = now + getQuestionDurationMs(room);
}

function closeDeliveryAndScheduleAnimation(
  room: MultiplayerRoomRecord,
  now: number,
): void {
  if (!room.innings || !room.activeDelivery) return;
  if (room.activeDelivery.pendingOutcome !== null) return;

  const d = room.activeDelivery;
  d.timedOutA = d.answerA === null;
  d.timedOutB = d.answerB === null;

  const aCorrect = d.answerA?.isCorrect ?? false;
  const bCorrect = d.answerB?.isCorrect ?? false;
  const batterIsA = room.innings.battingRole === "A";

  const batterCorrect = batterIsA ? aCorrect : bCorrect;
  const bowlerCorrect = batterIsA ? bCorrect : aCorrect;
  const batterTimedOut = batterIsA ? d.timedOutA : d.timedOutB;
  const bowlerTimedOut = batterIsA ? d.timedOutB : d.timedOutA;

  const strategy = d.selectedStrategy ?? "balanced";
  const outcome = calculateDeliveryOutcome(batterCorrect, bowlerCorrect, strategy);

  d.animationStartAtMs = now + ANIMATION_LEAD_MS;
  const impactDelay = outcome.isWicket ? WICKET_IMPACT_MS : BAT_IMPACT_MS;
  d.revealAtMs = d.animationStartAtMs + impactDelay;
  d.pendingOutcome = {
    runs: outcome.runs,
    isWicket: outcome.isWicket,
    isBoundary: outcome.isBoundary,
    isSix: outcome.isSix,
    isDot: outcome.isDot,
    label: outcome.label,
    preset: mapOutcomeToPreset(outcome.runs, outcome.isWicket),
    batterCorrect,
    bowlerCorrect,
    batterTimedOut,
    bowlerTimedOut,
    commentary: buildDeliveryCommentary(
      strategy,
      batterCorrect,
      bowlerCorrect,
      outcome.runs,
      outcome.isWicket,
    ),
  };

  room.phase = "DELIVERY_ANIMATING";
  room.phaseDeadlineAtMs = d.revealAtMs;
}

function revealDeliveryResult(room: MultiplayerRoomRecord, now: number): void {
  if (!room.innings || !room.activeDelivery) return;
  const d = room.activeDelivery;
  if (d.revealed || !d.pendingOutcome) return;

  const out = d.pendingOutcome;
  const inn = room.innings;

  inn.runs += out.runs;
  if (out.isWicket) {
    inn.wickets += 1;
  }
  inn.ballsBowled += 1;
  inn.ballsRemaining = Math.max(0, inn.maxBalls - inn.ballsBowled);
  inn.wicketsRemaining = Math.max(0, inn.maxWickets - inn.wickets);
  inn.deliveries[d.ballNumber - 1] = out.label;

  const batterStats = inn.battingRole === "A" ? inn.statsA : inn.statsB;
  const bowlerStats = inn.bowlingRole === "A" ? inn.statsA : inn.statsB;

  batterStats.runs += out.runs;
  batterStats.ballsFaced += 1;
  if (out.isBoundary) batterStats.fours += 1;
  if (out.isSix) batterStats.sixes += 1;
  if (out.isDot) batterStats.dotBalls += 1;
  if (out.batterTimedOut) batterStats.timeouts += 1;
  else if (out.batterCorrect) batterStats.correctAnswers += 1;
  else batterStats.incorrectAnswers += 1;

  bowlerStats.ballsBowled += 1;
  bowlerStats.runsConceded += out.runs;
  if (out.isWicket) bowlerStats.wicketsTaken += 1;
  if (out.isDot) bowlerStats.dotBalls += 1;
  if (out.bowlerTimedOut) bowlerStats.timeouts += 1;
  else if (out.bowlerCorrect) bowlerStats.correctAnswers += 1;
  else bowlerStats.incorrectAnswers += 1;

  const strat = d.selectedStrategy ?? d.preselectedStrategy ?? "balanced";
  if (!inn.strategiesA) inn.strategiesA = { defensive: 0, balanced: 0, aggressive: 0 };
  if (!inn.strategiesB) inn.strategiesB = { defensive: 0, balanced: 0, aggressive: 0 };
  if (!inn.ballRecords) inn.ballRecords = [];
  const batterStrats = inn.battingRole === "A" ? inn.strategiesA : inn.strategiesB;
  batterStrats[strat] += 1;

  if (d.questionA && d.questionB) {
    const selectedTextA =
      d.answerA && !d.timedOutA
        ? d.questionA.shuffledOptions.find((o) => o.tempId === d.answerA!.optionTempId)?.text ?? null
        : null;
    const selectedTextB =
      d.answerB && !d.timedOutB
        ? d.questionB.shuffledOptions.find((o) => o.tempId === d.answerB!.optionTempId)?.text ?? null
        : null;
    const outcomeA: "Correct" | "Wrong" | "Timeout" = d.timedOutA
      ? "Timeout"
      : d.answerA?.isCorrect
        ? "Correct"
        : "Wrong";
    const outcomeB: "Correct" | "Wrong" | "Timeout" = d.timedOutB
      ? "Timeout"
      : d.answerB?.isCorrect
        ? "Correct"
        : "Wrong";

    inn.ballRecords.push({
      ballNumber: d.ballNumber,
      overNotation: formatOverNotation(inn.ballsBowled),
      category: d.questionA.category,
      questionId: d.questionA.internalQuestionId,
      questionText: d.questionA.questionText,
      strategy:
        strat === "defensive"
          ? "Defensive"
          : strat === "aggressive"
            ? "Aggressive"
            : "Balanced",
      batterRole: inn.battingRole,
      bowlerRole: inn.bowlingRole,
      outcomeA,
      outcomeB,
      selectedA: selectedTextA,
      selectedB: selectedTextB,
      correctAnswer: d.questionA.correctAnswerText,
      explanation: d.questionA.explanation,
      runs: out.runs,
      isWicket: out.isWicket,
      resultLabel: out.label,
      updatedScore: `${inn.runs}/${inn.wickets}`,
    });
  }

  d.revealed = true;
  if (d.questionA) {
    void registerReportableDelivery({
      playerId: room.playerA.playerId,
      deliveryId: d.deliveryId,
      questionId: d.questionA.internalQuestionId,
      matchId: room.matchId,
    });
  }
  if (d.questionB) {
    void registerReportableDelivery({
      playerId: room.playerB.playerId,
      deliveryId: d.deliveryId,
      questionId: d.questionB.internalQuestionId,
      matchId: room.matchId,
    });
  }
  room.phase = "DELIVERY_RESULT";
  room.phaseDeadlineAtMs = now + RESULT_DISPLAY_MS;
}

/**
 * Pure deterministic transition after a delivery's reading pause finishes.
 * Handles chase completion, innings break, Super Over progression, and draws.
 */
export function evaluateEndOfDeliveryTransition(
  room: MultiplayerRoomRecord,
  now: number,
): boolean {
  if (!room.innings) return false;
  const inn = room.innings;

  const targetReached = inn.target !== null && inn.runs >= inn.target;
  const inningsEnded =
    targetReached || inn.ballsBowled >= inn.maxBalls || inn.wickets >= inn.maxWickets;

  if (!inningsEnded) {
    startStrategySelection(room, now);
    return false;
  }

  room.completedInnings.push(summarizeInnings(room, inn));

  if (inn.number === 1) {
    const nextTarget = inn.runs + 1;
    room.innings = {
      ...inn,
      target: nextTarget,
    };
    room.activeDelivery = null;
    room.phase = "INNINGS_BREAK";
    room.phaseDeadlineAtMs = now + INNINGS_BREAK_MS;
    return false;
  }

  // Innings 2 completed (normal or Super Over)
  const target = inn.target ?? 1;
  const isSuperOver = inn.superOverRound > 0;

  if (inn.runs >= target) {
    const winnerRole = inn.battingRole;
    const winnerTeam = teamForRole(room, winnerRole).toUpperCase();
    const wRem = Math.max(1, inn.maxWickets - inn.wickets);
    const bRem = Math.max(0, inn.maxBalls - inn.ballsBowled);
    const headline = isSuperOver
      ? `${winnerTeam} won Super Over ${inn.superOverRound} by ${wRem} ${wRem === 1 ? "wicket" : "wickets"}.`
      : bRem > 0
        ? `${winnerTeam} won by ${wRem} ${wRem === 1 ? "wicket" : "wickets"} with ${bRem} ${bRem === 1 ? "ball" : "balls"} remaining.`
        : `${winnerTeam} won by ${wRem} ${wRem === 1 ? "wicket" : "wickets"}.`;

    room.finalResult = {
      winnerRole,
      winnerTeamCode: winnerTeam,
      headline,
      reason: isSuperOver ? "super_over_win" : "chased_target",
      completionReason: "normal",
      forfeitedByRole: null,
      winnerRatingMultiplier: room.rankedEligible ? 1 : 0,
      loserRatingMultiplier: room.rankedEligible ? 1 : 0,
    };
    room.activeDelivery = null;
    room.phase = "MATCH_FINISHED";
    room.phaseDeadlineAtMs = null;
    return true;
  }

  if (inn.runs === target - 1) {
    // Tied scores
    if (inn.superOverRound < 3) {
      const nextRound = inn.superOverRound + 1;
      // First Super Over reverses normal Innings 1 batting order; subsequent alternate
      const baseFirstBatter = room.normalFirstBattingRole ?? "A";
      const nextBatter: "A" | "B" =
        nextRound % 2 === 1
          ? baseFirstBatter === "A"
            ? "B"
            : "A"
          : baseFirstBatter;
      const nextBowler: "A" | "B" = nextBatter === "A" ? "B" : "A";

      room.innings = createInningsRecord({
        number: 1,
        superOverRound: nextRound,
        battingRole: nextBatter,
        bowlingRole: nextBowler,
        target: null,
      });
      room.activeDelivery = null;
      room.phase = "SUPER_OVER_INTRO";
      room.phaseDeadlineAtMs = now + SUPER_OVER_INTRO_MS;
      return false;
    }

    room.finalResult = {
      winnerRole: null,
      winnerTeamCode: null,
      headline: "Match drawn after 3 tied Super Overs.",
      reason: "drawn_after_super_overs",
      completionReason: "normal",
      forfeitedByRole: null,
      winnerRatingMultiplier: 0,
      loserRatingMultiplier: 0,
    };
    room.activeDelivery = null;
    room.phase = "MATCH_FINISHED";
    room.phaseDeadlineAtMs = null;
    return true;
  }

  // Defending team won
  const winnerRole = inn.bowlingRole;
  const winnerTeam = teamForRole(room, winnerRole).toUpperCase();
  const margin = target - 1 - inn.runs;
  const headline = isSuperOver
    ? `${winnerTeam} won Super Over ${inn.superOverRound} by ${margin} ${margin === 1 ? "run" : "runs"}.`
    : `${winnerTeam} won by ${margin} ${margin === 1 ? "run" : "runs"}.`;

  room.finalResult = {
    winnerRole,
    winnerTeamCode: winnerTeam,
    headline,
    reason: isSuperOver ? "super_over_win" : "defended_target",
    completionReason: "normal",
    forfeitedByRole: null,
    winnerRatingMultiplier: room.rankedEligible ? 1 : 0,
    loserRatingMultiplier: room.rankedEligible ? 1 : 0,
  };
  room.activeDelivery = null;
  room.phase = "MATCH_FINISHED";
  room.phaseDeadlineAtMs = null;
  return true;
}

async function recordPlayedQuestionHistory(room: MultiplayerRoomRecord): Promise<void> {
  if (room.usedQuestionIds.length === 0) return;
  try {
    const rows: Array<{ playerId: string; questionId: string }> = [];
    for (const qId of room.usedQuestionIds) {
      rows.push({ playerId: room.playerA.playerId, questionId: qId });
      rows.push({ playerId: room.playerB.playerId, questionId: qId });
    }
    await prisma.playerQuestionHistory.createMany({ data: rows });
  } catch {
    // Non-fatal history write
  }
}

function formatScorecardRow(params: {
  teamCode: string;
  stats: MultiplayerInningsPlayerStats;
  wicketsLost: number;
  strategies: { defensive: number; balanced: number; aggressive: number };
}): PracticeTeamScorecard {
  const { teamCode, stats, wicketsLost, strategies } = params;
  const strikeRate =
    stats.ballsFaced > 0
      ? ((stats.runs / stats.ballsFaced) * 100).toFixed(1)
      : "0.0";
  const bowlingEconomy =
    stats.ballsBowled > 0
      ? (stats.runsConceded / (stats.ballsBowled / 6)).toFixed(2)
      : "0.00";
  const totalAnswered =
    stats.correctAnswers + stats.incorrectAnswers + stats.timeouts;
  const accuracy =
    totalAnswered > 0
      ? `${Math.round((stats.correctAnswers / totalAnswered) * 100)}%`
      : "0%";

  return {
    teamCode,
    runs: stats.runs,
    ballsFaced: stats.ballsFaced,
    wicketsLost,
    wicketsTaken: stats.wicketsTaken,
    fours: stats.fours,
    sixes: stats.sixes,
    dotBalls: stats.dotBalls,
    strikeRate,
    bowlingEconomy,
    correctAnswers: stats.correctAnswers,
    incorrectAnswers: stats.incorrectAnswers,
    timeouts: stats.timeouts,
    accuracy,
    strategies,
  };
}

function aggregateRoleStats(
  room: MultiplayerRoomRecord,
  role: "A" | "B",
  superOverOnly: boolean,
): {
  stats: MultiplayerInningsPlayerStats;
  wicketsLost: number;
  strategies: { defensive: number; balanced: number; aggressive: number };
} {
  const total = emptyPlayerStats();
  let wicketsLost = 0;
  const strategies = { defensive: 0, balanced: 0, aggressive: 0 };

  for (const inn of room.completedInnings) {
    const isSo = inn.superOverRound > 0;
    if (isSo !== superOverOnly) continue;

    const s = role === "A" ? inn.statsA : inn.statsB;
    const st = role === "A" ? inn.strategiesA : inn.strategiesB;
    total.runs += s.runs;
    total.ballsFaced += s.ballsFaced;
    total.fours += s.fours;
    total.sixes += s.sixes;
    total.dotBalls += s.dotBalls;
    total.wicketsTaken += s.wicketsTaken;
    total.runsConceded += s.runsConceded;
    total.ballsBowled += s.ballsBowled;
    total.correctAnswers += s.correctAnswers;
    total.incorrectAnswers += s.incorrectAnswers;
    total.timeouts += s.timeouts;

    strategies.defensive += st.defensive;
    strategies.balanced += st.balanced;
    strategies.aggressive += st.aggressive;

    if (inn.battingRole) {
      if (inn.battingRole === role) {
        wicketsLost += inn.wickets;
      }
    } else {
      const roleTeam = teamForRole(room, role);
      if (inn.battingTeamCode === roleTeam) {
        wicketsLost += inn.wickets;
      }
    }
  }

  return { stats: total, wicketsLost, strategies };
}

function buildTeamScorecards(
  room: MultiplayerRoomRecord,
  viewerRole: "A" | "B",
): {
  teamStats: [PracticeTeamScorecard, PracticeTeamScorecard];
  superOverStats?: [PracticeTeamScorecard, PracticeTeamScorecard];
} {
  const oppRole: "A" | "B" = viewerRole === "A" ? "B" : "A";
  const youNorm = aggregateRoleStats(room, viewerRole, false);
  const oppNorm = aggregateRoleStats(room, oppRole, false);

  const teamStats: [PracticeTeamScorecard, PracticeTeamScorecard] = [
    formatScorecardRow({
      teamCode: teamForRole(room, viewerRole),
      ...youNorm,
    }),
    formatScorecardRow({
      teamCode: teamForRole(room, oppRole),
      ...oppNorm,
    }),
  ];

  const hasSuperOver = room.completedInnings.some((i) => i.superOverRound > 0);
  if (!hasSuperOver) {
    return { teamStats };
  }

  const youSo = aggregateRoleStats(room, viewerRole, true);
  const oppSo = aggregateRoleStats(room, oppRole, true);
  return {
    teamStats,
    superOverStats: [
      formatScorecardRow({
        teamCode: teamForRole(room, viewerRole),
        ...youSo,
      }),
      formatScorecardRow({
        teamCode: teamForRole(room, oppRole),
        ...oppSo,
      }),
    ],
  };
}

async function persistCompletedMatch(room: MultiplayerRoomRecord): Promise<void> {
  if (room.phase !== "MATCH_FINISHED" || !room.finalResult) return;
  try {
    const winnerPlayerId =
      room.finalResult.winnerRole === "A"
        ? room.playerA.playerId
        : room.finalResult.winnerRole === "B"
          ? room.playerB.playerId
          : null;

    const forfeitedByPlayerId =
      room.finalResult.forfeitedByRole === "A"
        ? room.playerA.playerId
        : room.finalResult.forfeitedByRole === "B"
          ? room.playerB.playerId
          : null;

    await prisma.multiplayerMatch.upsert({
      where: { id: room.matchId },
      create: {
        id: room.matchId,
        matchType: room.matchType,
        rankedEligible: room.rankedEligible,
        category: room.category,
        difficultyMode: room.difficultyMode,
        playerAId: room.playerA.playerId,
        playerBId: room.playerB.playerId,
        playerATeamCode: room.playerA.teamCode,
        playerBTeamCode: room.playerB.teamCode,
        playerARating: room.playerA.rating,
        playerBRating: room.playerB.rating,
        winnerPlayerId,
        winnerTeamCode: room.finalResult.winnerTeamCode,
        forfeitedByPlayerId,
        completionReason: room.finalResult.completionReason,
        winnerRatingMultiplier: room.finalResult.winnerRatingMultiplier,
        loserRatingMultiplier: room.finalResult.loserRatingMultiplier,
        headline: room.finalResult.headline,
        reason: room.finalResult.reason,
        summaryPayload: room as unknown as object,
      },
      update: {},
    });

    const deliveryRows = room.completedInnings.flatMap((inn) =>
      inn.ballRecords.map((b) => ({
        matchId: room.matchId,
        superOverRound: inn.superOverRound,
        inningsNumber: inn.inningsNumber,
        ballNumber: b.ballNumber,
        overNotation: b.overNotation,
        category: b.category,
        questionId: b.questionId,
        questionText: b.questionText,
        strategy: b.strategy,
        batterPlayerId:
          b.batterRole === "A" ? room.playerA.playerId : room.playerB.playerId,
        bowlerPlayerId:
          b.bowlerRole === "A" ? room.playerA.playerId : room.playerB.playerId,
        batterOutcome: b.batterRole === "A" ? b.outcomeA : b.outcomeB,
        bowlerOutcome: b.bowlerRole === "A" ? b.outcomeA : b.outcomeB,
        batterSelectedText: b.batterRole === "A" ? b.selectedA : b.selectedB,
        bowlerSelectedText: b.bowlerRole === "A" ? b.selectedA : b.selectedB,
        correctAnswerText: b.correctAnswer,
        explanation: b.explanation,
        runs: b.runs,
        isWicket: b.isWicket,
        resultLabel: b.resultLabel,
        updatedScore: b.updatedScore,
      })),
    );

    if (deliveryRows.length > 0) {
      await prisma.multiplayerDelivery.createMany({
        data: deliveryRows,
        skipDuplicates: true,
      });
    }

    const statsA = room.completedInnings.reduce(
      (acc, inn) => ({
        correctAnswers: acc.correctAnswers + inn.statsA.correctAnswers,
        incorrectAnswers: acc.incorrectAnswers + inn.statsA.incorrectAnswers,
        timeouts: acc.timeouts + inn.statsA.timeouts,
      }),
      { correctAnswers: 0, incorrectAnswers: 0, timeouts: 0 },
    );
    const statsB = room.completedInnings.reduce(
      (acc, inn) => ({
        correctAnswers: acc.correctAnswers + inn.statsB.correctAnswers,
        incorrectAnswers: acc.incorrectAnswers + inn.statsB.incorrectAnswers,
        timeouts: acc.timeouts + inn.statsB.timeouts,
      }),
      { correctAnswers: 0, incorrectAnswers: 0, timeouts: 0 },
    );

    const settledRatings = await settleRankedMatchRatings({
      matchId: room.matchId,
      matchType: room.matchType,
      friendOrigin: Boolean(room.friendOrigin),
      rankedEligible: room.rankedEligible,
      category: room.category,
      difficultyMode: room.difficultyMode,
      completionReason: room.finalResult.completionReason,
      playerAId: room.playerA.playerId,
      playerBId: room.playerB.playerId,
      playerATeamCode: room.playerA.teamCode,
      playerBTeamCode: room.playerB.teamCode,
      winnerRole: room.finalResult.winnerRole,
      forfeitedByRole: room.finalResult.forfeitedByRole,
      statsA,
      statsB,
    });

    const settledTeamRatings = await settleTeamRatings({
      matchId: room.matchId,
      matchType: room.matchType,
      friendOrigin: Boolean(room.friendOrigin),
      rankedEligible: room.rankedEligible,
      completionReason: room.finalResult.completionReason,
      playerAId: room.playerA.playerId,
      playerBId: room.playerB.playerId,
      playerATeamCode: room.playerA.teamCode,
      playerBTeamCode: room.playerB.teamCode,
      winnerRole: room.finalResult.winnerRole,
      statsA,
      statsB,
    });

    if (settledRatings.settled || settledTeamRatings.status !== "not_applicable") {
      if (settledRatings.settled) {
        room.finalResult.ratingChanges = {
          A: settledRatings.playerA,
          B: settledRatings.playerB,
        };
      }
      if (settledTeamRatings.status !== "not_applicable") {
        room.finalResult.teamContribution = {
          A: settledTeamRatings.A,
          B: settledTeamRatings.B,
        };
      }
      await saveRoom(room);
      await prisma.multiplayerMatch.update({
        where: { id: room.matchId },
        data: { summaryPayload: room as unknown as object },
      });
      if (settledTeamRatings.status === "applied") {
        broadcastTeamLeaderboardUpdated({ updatedAtMs: Date.now() });
      }
      if (settledRatings.settled) {
        broadcastFanLeaderboardUpdated({
          category: room.category,
          teamCodes: [
            room.playerA.teamCode.toLowerCase(),
            room.playerB.teamCode.toLowerCase(),
          ],
          updatedAtMs: Date.now(),
        });
      }
    }

    if (room.matchType === "random" && room.rankedEligible) {
      void recordRankedPairingCheck(
        room.playerA.playerId,
        room.playerB.playerId,
        room.matchId,
      );
    }
    if (forfeitedByPlayerId) {
      void recordIntentionalForfeitCheck(forfeitedByPlayerId, room.matchId);
    }
  } catch {
    // Non-fatal persistence guard
  }
}

async function loadCompletedMatchFromDb(
  matchId: string,
  playerId: string,
): Promise<MultiplayerRoomRecord | null> {
  const row = await prisma.multiplayerMatch.findUnique({
    where: { id: matchId },
  });
  if (!row) return null;
  if (row.playerAId !== playerId && row.playerBId !== playerId) {
    throw new Error("You are not a participant in this match.");
  }
  const reconstructed = row.summaryPayload as unknown as MultiplayerRoomRecord;
  if (!reconstructed || !reconstructed.matchId) return null;
  return reconstructed;
}

export async function getHistoricalMatchSnapshot(
  matchId: string,
  playerId: string,
): Promise<MultiplayerMatchStatePayload | null> {
  const room = await loadCompletedMatchFromDb(matchId, playerId);
  if (!room) return null;
  return toPublicMatchState(room, playerId);
}

export async function createRoomForMatchedPair(params: {
  matchId: string;
  matchType?: "random" | "rematch" | "friend";
  friendOrigin?: boolean;
  rankedEligible?: boolean;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  playerA: { playerId: string; teamCode: string; rating: number };
  playerB: { playerId: string; teamCode: string; rating: number };
}): Promise<MultiplayerRoomRecord> {
  return withMatchLock(params.matchId, async () => {
    await ensureRedisConnected();
    const existing = await getRoom(params.matchId);
    if (existing) return existing;

    const matchType = params.matchType ?? "random";
    const friendOrigin = params.friendOrigin ?? matchType === "friend";
    const rankedEligible =
      params.rankedEligible ?? (matchType === "random" && !friendOrigin);

    const room: MultiplayerRoomRecord = {
      matchId: params.matchId,
      matchType,
      friendOrigin,
      rankedEligible,
      phase: "WAITING_FOR_PLAYERS",
      category: params.category,
      difficultyMode: params.difficultyMode,
      createdAtMs: Date.now(),
      phaseDeadlineAtMs: null,
      playerA: {
        ...params.playerA,
        ready: false,
        disconnectedAtMs: null,
        reconnectDeadlineAtMs: null,
      },
      playerB: {
        ...params.playerB,
        ready: false,
        disconnectedAtMs: null,
        reconnectDeadlineAtMs: null,
      },
      toss: null,
      normalFirstBattingRole: null,
      innings: null,
      completedInnings: [],
      usedQuestionIds: [],
      activeDelivery: null,
      finalResult: null,
      cancellationReason: null,
    };

    await saveRoom(room);
    return room;
  });
}

export async function createFriendMatchReservation(params: {
  category: string;
  difficultyMode: "Standard" | "Advanced";
  host: { playerId: string; teamCode: string };
  guest: { playerId: string; teamCode: string };
}): Promise<string> {
  await ensureRedisConnected();
  const matchId = `match_${randomUUID()}`;

  await redis
    .multi()
    .set(activeMatchPlayerKey(params.host.playerId), matchId, "EX", 300)
    .set(activeMatchPlayerKey(params.guest.playerId), matchId, "EX", 300)
    .sadd(ACTIVE_MATCHES_SET_KEY, matchId)
    .exec();

  const [hostRating, guestRating] = await Promise.all([
    getPlayerCategoryRatingValue(params.host.playerId, params.category),
    getPlayerCategoryRatingValue(params.guest.playerId, params.category),
  ]);

  await createRoomForMatchedPair({
    matchId,
    matchType: "friend",
    friendOrigin: true,
    rankedEligible: false,
    category: params.category,
    difficultyMode: params.difficultyMode,
    playerA: {
      playerId: params.host.playerId,
      teamCode: params.host.teamCode,
      rating: hostRating,
    },
    playerB: {
      playerId: params.guest.playerId,
      teamCode: params.guest.teamCode,
      rating: guestRating,
    },
  });

  return matchId;
}

export async function joinAndReadyMatchRoom(
  matchId: string,
  playerId: string,
  markReady: boolean,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    let room = await getRoom(matchId);
    if (!room) {
      room = await loadCompletedMatchFromDb(matchId, playerId);
      if (!room) throw new Error("Match room not found or has expired.");
      await saveRoom(room);
      return room;
    }

    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    const target = role === "A" ? room.playerA : room.playerB;
    target.disconnectedAtMs = null;
    target.reconnectDeadlineAtMs = null;
    if (markReady) target.ready = true;

    const now = Date.now();
    if (
      room.phase === "WAITING_FOR_PLAYERS" &&
      room.playerA.ready &&
      room.playerB.ready
    ) {
      room.phase = "MATCH_INTRO";
      room.phaseDeadlineAtMs = now + INTRO_DURATION_MS;
    }

    await saveRoom(room);
    return room;
  });
}

export async function submitTossCall(
  matchId: string,
  playerId: string,
  side: CoinSide,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) throw new Error("Match room not found.");
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");
    if (room.phase !== "TOSS_CALL" || !room.toss) {
      throw new Error("Toss call is not active.");
    }
    if (room.toss.callerRole !== role) {
      throw new Error("Only the selected toss caller can call the coin.");
    }
    if (room.toss.calledSide !== null || room.toss.coinResult !== null) {
      throw new Error("Coin side has already been called.");
    }

    resolveCoinFlip(room, side, Date.now());
    await saveRoom(room);
    return room;
  });
}

export async function submitTossDecision(
  matchId: string,
  playerId: string,
  choice: BatBowlChoice,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) throw new Error("Match room not found.");
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");
    if (room.phase !== "BAT_BOWL_DECISION" || !room.toss) {
      throw new Error("Bat or bowl decision is not active.");
    }
    if (room.toss.winnerRole !== role) {
      throw new Error("Only the toss winner can choose to bat or bowl.");
    }
    if (room.toss.decision !== null) {
      throw new Error("Toss decision has already been submitted.");
    }

    await finalizeTossDecision(room, choice, Date.now());
    await saveRoom(room);
    return room;
  });
}

export async function selectBattingStrategy(
  matchId: string,
  playerId: string,
  strategy: BattingStrategy,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) throw new Error("Match room not found.");
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");
    if (room.phase !== "STRATEGY_SELECTION" || !room.innings || !room.activeDelivery) {
      throw new Error("Strategy selection is not active.");
    }
    if (room.innings.battingRole !== role) {
      throw new Error("Only the batting player can choose a batting strategy.");
    }
    if (room.activeDelivery.selectedStrategy !== null) {
      throw new Error("Strategy has already been locked for this ball.");
    }
    if (strategy === "defensive" && room.innings.defensiveLeft <= 0) {
      throw new Error("No Defensive uses remaining in this innings.");
    }

    await lockStrategyAndDeliverQuestion(room, strategy, Date.now());
    await saveRoom(room);
    return room;
  });
}

export async function submitDeliveryAnswer(
  matchId: string,
  playerId: string,
  deliveryId: string,
  optionTempId: string,
): Promise<MultiplayerRoomRecord> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) throw new Error("Match room not found.");
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");
    if (room.phase !== "QUESTION_ACTIVE" || !room.activeDelivery) {
      throw new Error("Question is not currently active.");
    }

    const now = Date.now();
    if (room.phaseDeadlineAtMs && now > room.phaseDeadlineAtMs) {
      throw new Error("Question deadline has expired.");
    }

    const d = room.activeDelivery;
    if (d.deliveryId !== deliveryId) {
      throw new Error("Submission does not match the active delivery.");
    }

    const alreadyLocked = role === "A" ? d.answerA !== null : d.answerB !== null;
    if (alreadyLocked) {
      throw new Error("Your answer is already locked for this delivery.");
    }

    const playerQ = role === "A" ? d.questionA : d.questionB;
    if (!playerQ) {
      throw new Error("Delivery question state missing.");
    }

    const validation = validateSubmittedAnswer(playerQ, optionTempId);
    if (!validation.validOption) {
      throw new Error("Invalid answer option submitted.");
    }

    if (role === "A") {
      d.answerA = { optionTempId, isCorrect: validation.isCorrect };
    } else {
      d.answerB = { optionTempId, isCorrect: validation.isCorrect };
    }

    const totalWindowMs = getQuestionDurationMs(room);
    const remainingMs = room.phaseDeadlineAtMs
      ? Math.max(0, room.phaseDeadlineAtMs - now)
      : totalWindowMs;
    const responseTimeMs = Math.max(0, totalWindowMs - remainingMs);
    void recordFastCorrectCheck({
      playerId,
      matchId,
      responseTimeMs,
      isCorrect: validation.isCorrect,
    });

    if (d.answerA !== null && d.answerB !== null) {
      closeDeliveryAndScheduleAnimation(room, now);
    }

    await saveRoom(room);
    return room;
  });
}

export async function cancelMatchRoom(
  matchId: string,
  playerId: string,
  reason: string,
): Promise<MultiplayerRoomRecord | null> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) return null;
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");
    if (room.phase === "CANCELLED" || room.phase === "MATCH_FINISHED") return room;

    room.phase = "CANCELLED";
    room.phaseDeadlineAtMs = null;
    room.cancellationReason = reason;
    await saveRoom(room);
    await releaseRoomReservations(room);
    return room;
  });
}

const PRE_START_PHASES: readonly MultiplayerMatchPhase[] = [
  "WAITING_FOR_PLAYERS",
  "MATCH_INTRO",
  "TOSS_CALL",
  "COIN_SPIN",
  "BAT_BOWL_DECISION",
];

export function settleForfeitOrAbandon(
  room: MultiplayerRoomRecord,
  params: {
    completionReason: Exclude<MultiplayerCompletionReason, "normal">;
    forfeitedByRole: "A" | "B" | null;
  },
): boolean {
  if (room.phase === "MATCH_FINISHED" || room.phase === "CANCELLED") {
    return false;
  }

  // Preserve partial innings deliveries without fabricating unplayed balls
  if (room.innings && room.innings.ballsBowled > 0) {
    room.completedInnings.push(summarizeInnings(room, room.innings));
  }

  const { completionReason, forfeitedByRole } = params;

  if (completionReason === "both_disconnected" || completionReason === "server_error") {
    room.rankedEligible = false;
    room.finalResult = {
      winnerRole: null,
      winnerTeamCode: null,
      headline:
        completionReason === "both_disconnected"
          ? "Match abandoned — No rating change."
          : "Match ended due to a server error — No rating change.",
      reason: completionReason === "both_disconnected" ? "abandoned" : "server_error",
      completionReason,
      forfeitedByRole: null,
      winnerRatingMultiplier: 0,
      loserRatingMultiplier: 0,
    };
  } else {
    const winnerRole: "A" | "B" = forfeitedByRole === "A" ? "B" : "A";
    const winnerTeam = teamForRole(room, winnerRole).toUpperCase();
    const ranked = room.rankedEligible && room.matchType === "random";
    room.finalResult = {
      winnerRole,
      winnerTeamCode: winnerTeam,
      headline:
        completionReason === "intentional_leave"
          ? `${winnerTeam} won — Opponent left the match.`
          : `${winnerTeam} won — Opponent disconnected.`,
      reason: "forfeit",
      completionReason,
      forfeitedByRole,
      winnerRatingMultiplier: ranked ? 1 : 0,
      loserRatingMultiplier: ranked ? 2 : 0,
    };
  }

  room.phase = "MATCH_FINISHED";
  room.phaseDeadlineAtMs = null;
  room.activeDelivery = null;
  return true;
}

export async function forfeitMatchRoom(
  matchId: string,
  playerId: string,
): Promise<MultiplayerRoomRecord | null> {
  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) return null;
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    if (room.phase === "MATCH_FINISHED" || room.phase === "CANCELLED") {
      return room;
    }

    if (PRE_START_PHASES.includes(room.phase)) {
      room.phase = "CANCELLED";
      room.phaseDeadlineAtMs = null;
      room.cancellationReason = "Opponent left the match before start.";
      await saveRoom(room);
      await releaseRoomReservations(room);
      return room;
    }

    const settled = settleForfeitOrAbandon(room, {
      completionReason: "intentional_leave",
      forfeitedByRole: role,
    });
    if (settled) {
      await saveRoom(room);
      await persistCompletedMatch(room);
      await releaseRoomReservations(room);
      void recordPlayedQuestionHistory(room);
    }
    return room;
  });
}

export async function markPlayerDisconnectedInMatch(
  playerId: string,
): Promise<MultiplayerRoomRecord | null> {
  await ensureRedisConnected();
  const matchId = await redis.get(activeMatchPlayerKey(playerId));
  if (!matchId) return null;

  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) return null;
    if (room.phase === "CANCELLED" || room.phase === "MATCH_FINISHED") return null;
    const role = getPlayerRole(room, playerId);
    if (!role) return null;
    const target = role === "A" ? room.playerA : room.playerB;
    if (target.disconnectedAtMs === null) {
      const now = Date.now();
      const graceMs = PRE_START_PHASES.includes(room.phase)
        ? PRE_START_DISCONNECT_GRACE_MS
        : ACTIVE_RECONNECT_GRACE_MS;
      target.disconnectedAtMs = now;
      target.reconnectDeadlineAtMs = now + graceMs;
      await saveRoom(room);
    }
    return room;
  });
}

export async function markPlayerReconnectedInMatch(
  playerId: string,
): Promise<MultiplayerRoomRecord | null> {
  await ensureRedisConnected();
  const matchId = await redis.get(activeMatchPlayerKey(playerId));
  if (!matchId) return null;

  return withMatchLock(matchId, async () => {
    const room = await getRoom(matchId);
    if (!room) return null;
    if (room.phase === "CANCELLED" || room.phase === "MATCH_FINISHED") return null;
    const role = getPlayerRole(room, playerId);
    if (!role) return null;
    const target = role === "A" ? room.playerA : room.playerB;
    if (target.disconnectedAtMs !== null || target.reconnectDeadlineAtMs !== null) {
      target.disconnectedAtMs = null;
      target.reconnectDeadlineAtMs = null;
      await saveRoom(room);
      return room;
    }
    return null;
  });
}

export async function cancelPendingRematchOnLeave(
  playerId: string,
): Promise<{ room: MultiplayerRoomRecord; record: InternalRematchRecord } | null> {
  await ensureRedisConnected();
  const pendingMatches = await redis.smembers(REMATCH_SET_KEY);
  for (const matchId of pendingMatches) {
    const res = await withMatchLock(matchId, async () => {
      const room = await getRoom(matchId);
      if (!room) return null;
      const role = getPlayerRole(room, playerId);
      if (!role) return null;
      const raw = await redis.get(rematchKey(matchId));
      if (!raw) return null;
      const rec = JSON.parse(raw) as InternalRematchRecord;
      if (rec.status !== "pending") return null;
      const declined: InternalRematchRecord = {
        ...rec,
        status: "declined",
        expiresAtMs: null,
        message: `${teamForRole(room, role)} left the match.`,
      };
      await redis.set(rematchKey(matchId), JSON.stringify(declined), "EX", 60);
      await redis.srem(REMATCH_SET_KEY, matchId);
      return { room, record: declined };
    });
    if (res) return res;
  }
  return null;
}

export async function tickActiveMatchRooms(): Promise<MultiplayerRoomRecord[]> {
  await ensureRedisConnected();
  const matchIds = await redis.smembers(ROOMS_SET_KEY);
  const changedRooms: MultiplayerRoomRecord[] = [];
  const now = Date.now();

  for (const matchId of matchIds) {
    try {
      const updated = await withMatchLock(matchId, async () => {
      const room = await getRoom(matchId);
      if (!room) {
        await redis.srem(ROOMS_SET_KEY, matchId);
        return null;
      }

      if (room.phase === "CANCELLED" || room.phase === "MATCH_FINISHED") {
        await redis.srem(ROOMS_SET_KEY, matchId);
        return null;
      }

      const aExpired =
        room.playerA.reconnectDeadlineAtMs !== null &&
        now >= room.playerA.reconnectDeadlineAtMs;
      const bExpired =
        room.playerB.reconnectDeadlineAtMs !== null &&
        now >= room.playerB.reconnectDeadlineAtMs;

      if (PRE_START_PHASES.includes(room.phase)) {
        if (aExpired || bExpired) {
          room.phase = "CANCELLED";
          room.phaseDeadlineAtMs = null;
          room.cancellationReason = "Opponent disconnected before match start.";
          await saveRoom(room);
          await releaseRoomReservations(room);
          return room;
        }
      } else {
        const bothDisconnected =
          room.playerA.disconnectedAtMs !== null &&
          room.playerB.disconnectedAtMs !== null;

        if (bothDisconnected) {
          if (aExpired && bExpired) {
            settleForfeitOrAbandon(room, {
              completionReason: "both_disconnected",
              forfeitedByRole: null,
            });
            await saveRoom(room);
            await persistCompletedMatch(room);
            await releaseRoomReservations(room);
            void recordPlayedQuestionHistory(room);
            return room;
          }
        } else if (aExpired || bExpired) {
          const forfeitedRole: "A" | "B" = aExpired ? "A" : "B";
          settleForfeitOrAbandon(room, {
            completionReason: "disconnect_timeout",
            forfeitedByRole: forfeitedRole,
          });
          await saveRoom(room);
          await persistCompletedMatch(room);
          await releaseRoomReservations(room);
          void recordPlayedQuestionHistory(room);
          return room;
        }
      }

      if (!room.phaseDeadlineAtMs || now < room.phaseDeadlineAtMs) {
        return null;
      }

      if (room.phase === "MATCH_INTRO") {
        const callerRole: "A" | "B" = randomInt(2) === 0 ? "A" : "B";
        room.phase = "TOSS_CALL";
        room.phaseDeadlineAtMs = now + TOSS_CALL_DURATION_MS;
        room.toss = {
          callerRole,
          calledSide: null,
          coinResult: null,
          winnerRole: null,
          animationStartAtMs: null,
          decisionDeadlineAtMs: null,
          decision: null,
        };
        await saveRoom(room);
        return room;
      }

      if (room.phase === "TOSS_CALL") {
        resolveCoinFlip(room, "heads", now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "COIN_SPIN") {
        room.phase = "BAT_BOWL_DECISION";
        room.phaseDeadlineAtMs =
          room.toss?.decisionDeadlineAtMs ?? now + BAT_BOWL_DECISION_DURATION_MS;
        await saveRoom(room);
        return room;
      }

      if (room.phase === "BAT_BOWL_DECISION") {
        await finalizeTossDecision(room, "bat", now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "FIRST_INNINGS_READY" || room.phase === "SUPER_OVER_INTRO") {
        startStrategySelection(room, now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "INNINGS_BREAK" && room.innings) {
        const prev = room.innings;
        room.innings = createInningsRecord({
          number: 2,
          superOverRound: prev.superOverRound,
          battingRole: prev.bowlingRole,
          bowlingRole: prev.battingRole,
          target: prev.target,
        });
        startStrategySelection(room, now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "STRATEGY_SELECTION") {
        const preselected = room.activeDelivery?.preselectedStrategy ?? "balanced";
        await lockStrategyAndDeliverQuestion(room, preselected, now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "QUESTION_ACTIVE") {
        closeDeliveryAndScheduleAnimation(room, now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "DELIVERY_ANIMATING") {
        revealDeliveryResult(room, now);
        await saveRoom(room);
        return room;
      }

      if (room.phase === "DELIVERY_RESULT") {
        const finished = evaluateEndOfDeliveryTransition(room, now);
        await saveRoom(room);
        if (finished) {
          await persistCompletedMatch(room);
          await releaseRoomReservations(room);
          void recordPlayedQuestionHistory(room);
        }
        return room;
      }

      return null;
    });

    if (updated) {
      changedRooms.push(updated);
    }
    } catch {
      await redis.srem(ROOMS_SET_KEY, matchId);
    }
  }

  return changedRooms;
}

export function toPublicMatchState(
  room: MultiplayerRoomRecord,
  viewerPlayerId: string,
  now = Date.now(),
): MultiplayerMatchStatePayload {
  const viewerIsA = room.playerA.playerId === viewerPlayerId;
  const viewerRole: "A" | "B" = viewerIsA ? "A" : "B";
  const you = viewerIsA ? room.playerA : room.playerB;
  const opponent = viewerIsA ? room.playerB : room.playerA;

  const callerTeamCode =
    room.toss?.callerRole === "A" ? room.playerA.teamCode : room.playerB.teamCode;
  const winnerTeamCode =
    room.toss?.winnerRole === "A"
      ? room.playerA.teamCode
      : room.toss?.winnerRole === "B"
        ? room.playerB.teamCode
        : null;

  const battingTeamCode =
    room.innings?.battingRole === "A" ? room.playerA.teamCode : room.playerB.teamCode;
  const bowlingTeamCode =
    room.innings?.bowlingRole === "A" ? room.playerA.teamCode : room.playerB.teamCode;

  let delivery: MultiplayerDeliveryPublicState | null = null;
  if (room.activeDelivery) {
    const d = room.activeDelivery;
    const viewerQ = viewerIsA ? d.questionA : d.questionB;
    const viewerAns = viewerIsA ? d.answerA : d.answerB;
    const oppAns = viewerIsA ? d.answerB : d.answerA;
    const viewerTimedOut = viewerIsA ? d.timedOutA : d.timedOutB;

    const showReveal =
      room.phase === "DELIVERY_RESULT" && d.revealed && d.pendingOutcome && viewerQ;
    const showPreset =
      (room.phase === "DELIVERY_ANIMATING" || room.phase === "DELIVERY_RESULT") &&
      d.pendingOutcome;

    delivery = {
      ballNumber: d.ballNumber,
      selectedStrategy: d.selectedStrategy ?? d.preselectedStrategy ?? "balanced",
      question: viewerQ ? createPublicDeliveryPayload(viewerQ) : null,
      maxQuestionSeconds: getQuestionDurationMs(room) / 1000,
      youAnswered: viewerAns !== null,
      youLockedTempId: viewerAns?.optionTempId ?? null,
      youTimedOut: viewerTimedOut,
      opponentAnswered: oppAns !== null,
      animationStartAtMs: d.animationStartAtMs,
      revealAtMs: d.revealAtMs,
      outcomePreset: showPreset ? d.pendingOutcome!.preset : null,
      reveal: showReveal
        ? {
            runs: d.pendingOutcome!.runs,
            isWicket: d.pendingOutcome!.isWicket,
            label: d.pendingOutcome!.label,
            batterCorrect: d.pendingOutcome!.batterCorrect,
            bowlerCorrect: d.pendingOutcome!.bowlerCorrect,
            batterTimedOut: d.pendingOutcome!.batterTimedOut,
            bowlerTimedOut: d.pendingOutcome!.bowlerTimedOut,
            ...createDeliveryRevealPayload(viewerQ!),
            commentary: buildViewerDeliveryCommentary({
              strategy: d.selectedStrategy ?? d.preselectedStrategy ?? "balanced",
              batterCorrect: d.pendingOutcome!.batterCorrect,
              bowlerCorrect: d.pendingOutcome!.bowlerCorrect,
              batterTimedOut: d.pendingOutcome!.batterTimedOut,
              bowlerTimedOut: d.pendingOutcome!.bowlerTimedOut,
              runs: d.pendingOutcome!.runs,
              isWicket: d.pendingOutcome!.isWicket,
              viewerIsBatter: room.innings?.battingRole === viewerRole,
              opponentTeamCode: opponent.teamCode,
            }),
          }
        : null,
    };
  }

  const scorecards =
    room.phase === "MATCH_FINISHED"
      ? buildTeamScorecards(room, viewerRole)
      : null;

  return {
    matchId: room.matchId,
    matchType: room.matchType ?? "random",
    isFriendMatch: Boolean(room.friendOrigin || room.matchType === "friend"),
    rankedEligible: room.rankedEligible ?? true,
    phase: room.phase,
    category: room.category,
    difficultyMode: room.difficultyMode,
    serverNowMs: now,
    phaseDeadlineAtMs: room.phaseDeadlineAtMs,
    you: { teamCode: you.teamCode, rating: you.rating, ready: you.ready },
    opponent: {
      teamCode: opponent.teamCode,
      rating: opponent.rating,
      ready: opponent.ready,
    },
    toss: room.toss
      ? {
          youAreCaller: room.toss.callerRole === viewerRole,
          callerTeamCode,
          calledSide: room.toss.calledSide,
          coinResult: room.toss.coinResult,
          youWonToss:
            room.toss.winnerRole === null ? null : room.toss.winnerRole === viewerRole,
          winnerTeamCode,
          animationStartAtMs: room.toss.animationStartAtMs,
          decisionDeadlineAtMs: room.toss.decisionDeadlineAtMs,
          decision: room.toss.decision,
        }
      : null,
    innings: room.innings
      ? {
          number: room.innings.number,
          superOverRound: room.innings.superOverRound,
          maxBalls: room.innings.maxBalls,
          maxWickets: room.innings.maxWickets,
          battingTeamCode,
          bowlingTeamCode,
          localRole: room.innings.battingRole === viewerRole ? "batting" : "bowling",
          runs: room.innings.runs,
          wickets: room.innings.wickets,
          ballsBowled: room.innings.ballsBowled,
          ballsRemaining: room.innings.ballsRemaining,
          wicketsRemaining: room.innings.wicketsRemaining,
          defensiveLeft: room.innings.defensiveLeft,
          target: room.innings.target,
          deliveries: room.innings.deliveries,
          youStats: viewerIsA ? room.innings.statsA : room.innings.statsB,
          opponentStats: viewerIsA ? room.innings.statsB : room.innings.statsA,
        }
      : null,
    completedInnings: room.completedInnings.map(
      ({ statsA: _a, statsB: _b, strategiesA: _sa, strategiesB: _sb, ballRecords, ...summary }) => ({
        ...summary,
        balls: (ballRecords ?? []).map(
          (b): MultiplayerCompletedBall => ({
            ballNumber: b.ballNumber,
            overNotation: b.overNotation,
            category: b.category,
            questionText: b.questionText,
            strategy: b.strategy,
            userOutcome: viewerIsA ? b.outcomeA : b.outcomeB,
            opponentOutcome: viewerIsA ? b.outcomeB : b.outcomeA,
            userSelectedAnswer: viewerIsA ? b.selectedA : b.selectedB,
            opponentSelectedAnswer: viewerIsA ? b.selectedB : b.selectedA,
            correctAnswer: b.correctAnswer,
            explanation: b.explanation,
            resultLabel: b.resultLabel,
            updatedScore: b.updatedScore,
          }),
        ),
      }),
    ),
    delivery,
    finalResult:
      room.finalResult && scorecards
        ? (() => {
            const outcomeType: "victory" | "defeat" | "draw" =
              room.finalResult.winnerRole === null
                ? "draw"
                : room.finalResult.winnerRole === viewerRole
                  ? "victory"
                  : "defeat";
            const completionReason = room.finalResult.completionReason ?? "normal";
            const forfeitByYou =
              room.finalResult.forfeitedByRole === null
                ? null
                : room.finalResult.forfeitedByRole === viewerRole;

            let headline = room.finalResult.headline;
            if (completionReason === "intentional_leave") {
              headline =
                outcomeType === "victory"
                  ? "Victory — Opponent left the match."
                  : "Defeat — You left the match.";
            } else if (completionReason === "disconnect_timeout") {
              headline =
                outcomeType === "victory"
                  ? "Victory — Opponent disconnected."
                  : "Defeat — Connection timeout.";
            } else if (completionReason === "both_disconnected") {
              headline = "Match abandoned — No rating change.";
            } else if (
              you.teamCode === opponent.teamCode &&
              room.finalResult.winnerTeamCode
            ) {
              const label = outcomeType === "victory" ? "(You)" : "(Opponent)";
              const upperTeam = room.finalResult.winnerTeamCode.toUpperCase();
              headline = headline.replace(
                new RegExp(`^${room.finalResult.winnerTeamCode}\\b`, "i"),
                `${upperTeam} ${label}`,
              );
            }

            return {
              outcomeType,
              winnerTeamCode: room.finalResult.winnerTeamCode,
              headline,
              reason: room.finalResult.reason,
              completionReason,
              forfeitByYou,
              winnerRatingMultiplier: room.finalResult.winnerRatingMultiplier ?? 1,
              loserRatingMultiplier: room.finalResult.loserRatingMultiplier ?? 1,
              ratingChanges: room.finalResult.ratingChanges
                ? {
                    you: viewerIsA
                      ? room.finalResult.ratingChanges.A
                      : room.finalResult.ratingChanges.B,
                    opponent: viewerIsA
                      ? room.finalResult.ratingChanges.B
                      : room.finalResult.ratingChanges.A,
                  }
                : null,
              teamContribution: room.finalResult.teamContribution
                ? viewerIsA
                  ? room.finalResult.teamContribution.A
                  : room.finalResult.teamContribution.B
                : null,
              ...scorecards,
            };
          })()
        : null,
    connection: {
      opponentConnected: opponent.disconnectedAtMs === null,
      opponentReconnectDeadlineAtMs: opponent.reconnectDeadlineAtMs ?? null,
      youReconnectDeadlineAtMs: you.reconnectDeadlineAtMs ?? null,
    },
    rematch: null,
    cancellationReason: room.cancellationReason,
  };
}

interface InternalRematchRecord {
  matchId: string;
  requesterRole: "A" | "B";
  status: "pending" | "declined" | "expired" | "accepted" | "idle";
  expiresAtMs: number | null;
  newMatchId: string | null;
  message: string | null;
}

export function formatRematchForViewer(
  rec: InternalRematchRecord | null,
  viewerRole: "A" | "B",
): MultiplayerRematchState {
  if (!rec || rec.status === "idle") {
    return { status: "idle", expiresAtMs: null, newMatchId: null, message: null };
  }
  if (rec.status === "pending") {
    return {
      status: rec.requesterRole === viewerRole ? "sent" : "received",
      expiresAtMs: rec.expiresAtMs,
      newMatchId: null,
      message: rec.message,
    };
  }
  return {
    status: rec.status,
    expiresAtMs: rec.expiresAtMs,
    newMatchId: rec.newMatchId,
    message: rec.message,
  };
}

async function createAcceptedRematchRoom(
  room: MultiplayerRoomRecord,
): Promise<string> {
  const newMatchId = `match_${randomUUID()}`;
  await redis
    .multi()
    .set(activeMatchPlayerKey(room.playerA.playerId), newMatchId, "EX", 300)
    .set(activeMatchPlayerKey(room.playerB.playerId), newMatchId, "EX", 300)
    .sadd(ACTIVE_MATCHES_SET_KEY, newMatchId)
    .exec();

  await createRoomForMatchedPair({
    matchId: newMatchId,
    matchType: "rematch",
    friendOrigin: Boolean(room.friendOrigin || room.matchType === "friend"),
    rankedEligible: false,
    category: room.category,
    difficultyMode: room.difficultyMode,
    playerA: {
      playerId: room.playerA.playerId,
      teamCode: room.playerA.teamCode,
      rating: room.playerA.rating,
    },
    playerB: {
      playerId: room.playerB.playerId,
      teamCode: room.playerB.teamCode,
      rating: room.playerB.rating,
    },
  });

  return newMatchId;
}

export async function requestRematch(
  matchId: string,
  playerId: string,
): Promise<{
  room: MultiplayerRoomRecord;
  record: InternalRematchRecord;
}> {
  return withMatchLock(matchId, async () => {
    let room = await getRoom(matchId);
    if (!room) {
      room = await loadCompletedMatchFromDb(matchId, playerId);
    }
    if (!room || room.phase !== "MATCH_FINISHED") {
      throw new Error("Rematch is only available after match completion.");
    }
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    const raw = await redis.get(rematchKey(matchId));
    const existing = raw ? (JSON.parse(raw) as InternalRematchRecord) : null;
    const now = Date.now();

    if (existing && existing.status === "accepted" && existing.newMatchId) {
      return { room, record: existing };
    }

    // Simultaneous requests automatically accept
    if (
      existing &&
      existing.status === "pending" &&
      existing.requesterRole !== role &&
      existing.expiresAtMs &&
      existing.expiresAtMs > now
    ) {
      const newMatchId = await createAcceptedRematchRoom(room);
      const accepted: InternalRematchRecord = {
        matchId,
        requesterRole: existing.requesterRole,
        status: "accepted",
        expiresAtMs: null,
        newMatchId,
        message: "Both players requested a rematch!",
      };
      await redis.set(rematchKey(matchId), JSON.stringify(accepted), "EX", 120);
      await redis.srem(REMATCH_SET_KEY, matchId);
      return { room, record: accepted };
    }

    const record: InternalRematchRecord = {
      matchId,
      requesterRole: role,
      status: "pending",
      expiresAtMs: now + REMATCH_TTL_MS,
      newMatchId: null,
      message: null,
    };
    await redis.set(rematchKey(matchId), JSON.stringify(record), "EX", 120);
    await redis.sadd(REMATCH_SET_KEY, matchId);
    return { room, record };
  });
}

export async function respondRematch(
  matchId: string,
  playerId: string,
  accept: boolean,
): Promise<{
  room: MultiplayerRoomRecord;
  record: InternalRematchRecord;
}> {
  return withMatchLock(matchId, async () => {
    let room = await getRoom(matchId);
    if (!room) {
      room = await loadCompletedMatchFromDb(matchId, playerId);
    }
    if (!room) throw new Error("Match not found.");
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    const raw = await redis.get(rematchKey(matchId));
    const existing = raw ? (JSON.parse(raw) as InternalRematchRecord) : null;
    if (!existing || existing.status !== "pending") {
      throw new Error("No active rematch request to respond to.");
    }
    if (existing.requesterRole === role) {
      throw new Error("You cannot respond to your own rematch request.");
    }
    if (existing.expiresAtMs && Date.now() > existing.expiresAtMs) {
      const expired: InternalRematchRecord = {
        ...existing,
        status: "expired",
        expiresAtMs: null,
        message: "Rematch request expired.",
      };
      await redis.set(rematchKey(matchId), JSON.stringify(expired), "EX", 60);
      await redis.srem(REMATCH_SET_KEY, matchId);
      return { room, record: expired };
    }

    if (!accept) {
      const declined: InternalRematchRecord = {
        ...existing,
        status: "declined",
        expiresAtMs: null,
        message: `${teamForRole(room, role)} declined the rematch.`,
      };
      await redis.set(rematchKey(matchId), JSON.stringify(declined), "EX", 60);
      await redis.srem(REMATCH_SET_KEY, matchId);
      return { room, record: declined };
    }

    const newMatchId = await createAcceptedRematchRoom(room);
    const accepted: InternalRematchRecord = {
      ...existing,
      status: "accepted",
      expiresAtMs: null,
      newMatchId,
      message: "Rematch accepted! Starting new match...",
    };
    await redis.set(rematchKey(matchId), JSON.stringify(accepted), "EX", 120);
    await redis.srem(REMATCH_SET_KEY, matchId);
    return { room, record: accepted };
  });
}

export async function cancelRematch(
  matchId: string,
  playerId: string,
): Promise<{
  room: MultiplayerRoomRecord;
  record: InternalRematchRecord;
}> {
  return withMatchLock(matchId, async () => {
    let room = await getRoom(matchId);
    if (!room) {
      room = await loadCompletedMatchFromDb(matchId, playerId);
    }
    if (!room) throw new Error("Match not found.");
    const role = getPlayerRole(room, playerId);
    if (!role) throw new Error("You are not a participant in this match.");

    const idle: InternalRematchRecord = {
      matchId,
      requesterRole: role,
      status: "idle",
      expiresAtMs: null,
      newMatchId: null,
      message: null,
    };
    await redis.del(rematchKey(matchId));
    await redis.srem(REMATCH_SET_KEY, matchId);
    return { room, record: idle };
  });
}

export async function tickActiveRematches(): Promise<
  Array<{ room: MultiplayerRoomRecord; record: InternalRematchRecord }>
> {
  await ensureRedisConnected();
  const matchIds = await redis.smembers(REMATCH_SET_KEY);
  const expiredList: Array<{ room: MultiplayerRoomRecord; record: InternalRematchRecord }> = [];
  const now = Date.now();

  for (const matchId of matchIds) {
    const res = await withMatchLock(matchId, async () => {
      const raw = await redis.get(rematchKey(matchId));
      if (!raw) {
        await redis.srem(REMATCH_SET_KEY, matchId);
        return null;
      }
      const rec = JSON.parse(raw) as InternalRematchRecord;
      if (rec.status !== "pending" || !rec.expiresAtMs || now < rec.expiresAtMs) {
        if (rec.status !== "pending") await redis.srem(REMATCH_SET_KEY, matchId);
        return null;
      }
      const room = await getRoom(matchId);
      const expired: InternalRematchRecord = {
        ...rec,
        status: "expired",
        expiresAtMs: null,
        message: "Rematch request expired.",
      };
      await redis.set(rematchKey(matchId), JSON.stringify(expired), "EX", 60);
      await redis.srem(REMATCH_SET_KEY, matchId);
      return room ? { room, record: expired } : null;
    });
    if (res) expiredList.push(res);
  }

  return expiredList;
}
