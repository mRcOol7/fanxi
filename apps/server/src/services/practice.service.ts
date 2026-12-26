import { randomInt, randomUUID } from "crypto";
import type {
  BotDifficulty,
  PracticeCategoryAvailability,
  PracticeCompletedBall,
  PracticeInningsSummary,
  PracticePhase,
  PracticePublicState,
  PracticeSetupRequest,
  PracticeTeamScorecard,
  PublicDeliveryPayload,
  PublicDeliveryRevealPayload,
} from "@fanxi/shared";
import { prisma } from "../config/database";
import { registerReportableDelivery } from "../questions/report.service";
import {
  BrainCricketMatch,
  buildViewerDeliveryCommentary,
  InvalidMatchActionError,
  loadMatchQuestionSet,
  type BattingStrategy,
  type DeliveryBroadcast,
  type InningsScorecard,
  type MatchDifficultyMode,
  type MatchQuestionSet,
  type PlayerMatchStats,
  type TossChoice,
} from "../game-engine";
import {
  chooseBotStrategy,
  planBotAnswer,
  type BotPlannedAnswer,
} from "../game-engine/bot";
import { AppError } from "../middleware/error.middleware";
import { CRICKET_CATEGORY_NAMES, QUESTION_CATEGORIES } from "../questions/categories";
import { getQuestionBankStats } from "../questions/stats";

const BOT_PLAYER_ID = "practice_bot";

interface DeliveryAuditRecord {
  questionText: string;
  correctAnswer: string;
  explanation: string | null;
  userOutcome: "Correct" | "Wrong" | "Timeout";
  opponentOutcome: "Correct" | "Wrong" | "Timeout";
}

interface PracticeSession {
  matchId: string;
  playerId: string;
  userTeamCode: string;
  opponentTeamCode: string;
  category: string;
  difficultyMode: MatchDifficultyMode;
  botDifficulty: BotDifficulty;
  engine: BrainCricketMatch;
  questionSet: MatchQuestionSet;
  phase: PracticePhase;
  deadlineMs: number | null;
  userCalledSide: "heads" | "tails" | null;
  revealedSide: "heads" | "tails" | null;
  tossWinner: "user" | "bot" | null;
  activeDelivery: DeliveryBroadcast | null;
  botPlannedAnswer: BotPlannedAnswer | null;
  botSubmittedThisBall: boolean;
  userLockedTempId: string | null;
  currentBallStrategy: BattingStrategy | null;
  lastResult: {
    runs: number;
    isWicket: boolean;
    label: string;
    explanation: string;
    reveal: PublicDeliveryRevealPayload;
  } | null;
  auditByBallKey: Map<string, DeliveryAuditRecord>;
  userTimeouts: number;
  botTimeouts: number;
  userSoTimeouts: number;
  botSoTimeouts: number;
  createdAtMs: number;
}

const activeMatchesById = new Map<string, PracticeSession>();
const activeMatchIdByPlayer = new Map<string, string>();

let availabilityCache: {
  data: PracticeCategoryAvailability[];
  expiresAtMs: number;
} | null = null;

export async function getPracticeCategoryAvailability(): Promise<
  PracticeCategoryAvailability[]
> {
  if (availabilityCache && Date.now() < availabilityCache.expiresAtMs) {
    return availabilityCache.data;
  }
  const stats = await getQuestionBankStats();

  const cricketHard =
    (stats.byCategory["Cricket"]?.hard ?? 0) + (stats.byCategory["IPL"]?.hard ?? 0);

  let genEasy = 0;
  let genMed = 0;
  let genHard = 0;
  for (const [name, counts] of Object.entries(stats.byCategory)) {
    if (!CRICKET_CATEGORY_NAMES.has(name)) {
      genEasy += counts.easy;
      genMed += counts.medium;
      genHard += counts.hard;
    }
  }

  // Matches loadMatchQuestionSet({ includeSuperOverReserve: true }):
  // Mixed Standard: general (4 easy, 12 medium, 6 hard) + cricket/IPL (8 hard)
  // Mixed Advanced: general (10 medium, 12 hard) + cricket/IPL (8 hard)
  const mixedStandardReady =
    genEasy >= 4 && genMed >= 12 && genHard >= 6 && cricketHard >= 8;
  const mixedAdvancedReady =
    genMed >= 10 && genHard >= 12 && cricketHard >= 8;

  const list: PracticeCategoryAvailability[] = [
    {
      category: "Mixed",
      standardReady: mixedStandardReady,
      advancedReady: mixedAdvancedReady,
    },
  ];

  // Individual category (12 normal + 18 Super Over reserve):
  // Standard: 4 easy, 12 medium, 14 hard
  // Advanced: 10 medium, 20 hard
  for (const cat of QUESTION_CATEGORIES) {
    const c = stats.byCategory[cat.name];
    list.push({
      category: cat.name,
      standardReady: Boolean(c && c.easy >= 4 && c.medium >= 12 && c.hard >= 14),
      advancedReady: Boolean(c && c.medium >= 10 && c.hard >= 20),
    });
  }

  availabilityCache = {
    data: list,
    expiresAtMs: Date.now() + 60_000,
  };
  return list;
}

export async function startPracticeMatch(
  playerId: string,
  config: PracticeSetupRequest,
): Promise<PracticePublicState> {
  const player = await prisma.anonymousPlayer.findUnique({
    where: { id: playerId },
    include: { selectedTeam: true },
  });

  if (!player?.selectedTeam) {
    throw new AppError("Please select your IPL team before starting practice.", 400);
  }

  const activeTeams = await prisma.team.findMany({
    where: { isActive: true },
    select: { code: true },
  });
  const validCodes = activeTeams.map((t) => t.code);

  let opponentTeamCode: string;
  if (config.opponentTeamCode === "random") {
    const pool = validCodes.filter((c) => c !== player.selectedTeam!.code);
    opponentTeamCode = pool[randomInt(0, pool.length)] ?? validCodes[0]!;
  } else {
    const normalized = config.opponentTeamCode.trim().toLowerCase();
    if (!validCodes.includes(normalized)) {
      throw new AppError("Invalid opponent team code.", 400);
    }
    opponentTeamCode = normalized;
  }

  let questionSet: MatchQuestionSet;
  try {
    questionSet = await loadMatchQuestionSet({
      category: config.category,
      difficultyMode: config.difficultyMode,
      playerIds: [playerId],
      includeSuperOverReserve: true,
    });
  } catch {
    questionSet = await loadMatchQuestionSet({
      category: config.category,
      difficultyMode: config.difficultyMode,
      playerIds: [playerId],
      includeSuperOverReserve: false,
    });
  }

  // Clean up any prior abandoned practice session for this player
  const prevMatchId = activeMatchIdByPlayer.get(playerId);
  if (prevMatchId) {
    activeMatchesById.delete(prevMatchId);
  }

  const matchId = `prac_${randomUUID()}`;
  const engine = new BrainCricketMatch({
    matchId,
    player1Id: playerId,
    player2Id: BOT_PLAYER_ID,
    difficultyMode: config.difficultyMode,
    questionSet,
  });

  const session: PracticeSession = {
    matchId,
    playerId,
    userTeamCode: player.selectedTeam.code,
    opponentTeamCode,
    category: config.category,
    difficultyMode: config.difficultyMode,
    botDifficulty: config.botDifficulty,
    engine,
    questionSet,
    phase: "TOSS_SELECTION",
    deadlineMs: Date.now() + 10_000,
    userCalledSide: null,
    revealedSide: null,
    tossWinner: null,
    activeDelivery: null,
    botPlannedAnswer: null,
    botSubmittedThisBall: false,
    userLockedTempId: null,
    currentBallStrategy: null,
    lastResult: null,
    auditByBallKey: new Map(),
    userTimeouts: 0,
    botTimeouts: 0,
    userSoTimeouts: 0,
    botSoTimeouts: 0,
    createdAtMs: Date.now(),
  };

  activeMatchesById.set(matchId, session);
  activeMatchIdByPlayer.set(playerId, matchId);

  return serializeSession(session);
}

export function getActivePracticeMatch(playerId: string): PracticePublicState | null {
  const matchId = activeMatchIdByPlayer.get(playerId);
  if (!matchId) return null;
  const session = activeMatchesById.get(matchId);
  if (!session) return null;
  syncSessionTimers(session);
  return serializeSession(session);
}

export function abandonPracticeMatch(playerId: string, matchId: string): void {
  const session = getOwnedSession(playerId, matchId);
  activeMatchesById.delete(session.matchId);
  if (activeMatchIdByPlayer.get(playerId) === session.matchId) {
    activeMatchIdByPlayer.delete(playerId);
  }
}

export function callPracticeToss(
  playerId: string,
  matchId: string,
  side: "heads" | "tails",
): PracticePublicState {
  const session = getOwnedSession(playerId, matchId);
  if (session.phase !== "TOSS_SELECTION") {
    throw new AppError("Toss call is not active.", 409);
  }

  const flip: "heads" | "tails" = randomInt(0, 2) === 0 ? "heads" : "tails";
  const userWon = flip === side;
  const { deadlineMs } = session.engine.startToss(userWon ? 0 : 1);

  session.userCalledSide = side;
  session.revealedSide = flip;
  session.tossWinner = userWon ? "user" : "bot";

  if (!userWon) {
    // Bot decides immediately (usually bat first, or 25% bowl first)
    const botChoice: TossChoice = Math.random() < 0.75 ? "bat" : "bowl";
    session.engine.submitTossDecision(BOT_PLAYER_ID, botChoice);
    session.phase = "INNINGS_START";
    session.deadlineMs = Date.now() + 2500;
  } else {
    session.phase = "TOSS_DECISION";
    session.deadlineMs = deadlineMs;
  }

  return serializeSession(session);
}

export function submitPracticeTossDecision(
  playerId: string,
  matchId: string,
  choice: TossChoice,
): PracticePublicState {
  const session = getOwnedSession(playerId, matchId);
  if (session.phase !== "TOSS_DECISION") {
    throw new AppError("Toss decision is not active.", 409);
  }

  session.engine.submitTossDecision(playerId, choice);
  session.phase = "INNINGS_START";
  session.deadlineMs = Date.now() + 2500;
  return serializeSession(session);
}

export function advancePracticeMatch(
  playerId: string,
  matchId: string,
): PracticePublicState {
  const session = getOwnedSession(playerId, matchId);
  syncSessionTimers(session);

  if (
    session.phase === "INNINGS_START" ||
    session.phase === "INNINGS_BREAK" ||
    session.phase === "SUPER_OVER"
  ) {
    const { strategyDeadlineMs } = session.engine.startInnings();
    enterStrategyOrBotStrategy(session, strategyDeadlineMs);
    return serializeSession(session);
  }

  if (session.phase === "DELIVERY_RESULT") {
    const nextEngineState = session.engine.advanceAfterDelivery();
    session.lastResult = null;
    session.activeDelivery = null;
    session.userLockedTempId = null;
    session.currentBallStrategy = null;
    session.botSubmittedThisBall = false;
    session.botPlannedAnswer = null;

    if (nextEngineState === "STRATEGY_SELECTION") {
      enterStrategyOrBotStrategy(session, Date.now() + 3000);
    } else if (nextEngineState === "INNINGS_BREAK") {
      session.phase = "INNINGS_BREAK";
      session.deadlineMs = Date.now() + 5000;
    } else if (nextEngineState === "SUPER_OVER") {
      session.phase = "SUPER_OVER";
      session.deadlineMs = Date.now() + 4000;
    } else if (nextEngineState === "MATCH_FINISHED") {
      session.phase = "MATCH_FINISHED";
      session.deadlineMs = null;
    }
    return serializeSession(session);
  }

  return serializeSession(session);
}

export function selectPracticeStrategy(
  playerId: string,
  matchId: string,
  strategy: BattingStrategy,
): PracticePublicState {
  const session = getOwnedSession(playerId, matchId);
  syncSessionTimers(session);

  if (session.phase !== "STRATEGY_SELECTION") {
    throw new AppError("Strategy selection is not active.", 409);
  }

  const innings = session.engine.getCurrentInnings()!;
  if (innings.battingPlayerId !== playerId) {
    throw new AppError("Opponent is batting this innings.", 403);
  }

  const broadcast = session.engine.selectStrategy(playerId, strategy);
  session.currentBallStrategy = strategy;
  activateQuestionState(session, broadcast);
  return serializeSession(session);
}

export function submitPracticeAnswer(
  playerId: string,
  matchId: string,
  tempId: string,
): PracticePublicState {
  const session = getOwnedSession(playerId, matchId);
  syncSessionTimers(session);

  if (session.phase !== "QUESTION_ACTIVE") {
    throw new AppError("Question is not active.", 409);
  }
  if (session.userLockedTempId !== null) {
    throw new AppError("Answer already locked for this delivery.", 409);
  }

  const res = session.engine.submitAnswer(playerId, tempId);
  session.userLockedTempId = tempId;

  if (res.settled && res.reveal) {
    recordSettledDelivery(session, res.reveal);
  } else {
    session.phase = "ANSWER_LOCKED";
  }

  return serializeSession(session);
}

export function tickPracticeMatch(
  playerId: string,
  matchId: string,
): PracticePublicState {
  const session = getOwnedSession(playerId, matchId);
  syncSessionTimers(session);
  return serializeSession(session);
}

function enterStrategyOrBotStrategy(
  session: PracticeSession,
  strategyDeadlineMs: number,
): void {
  const innings = session.engine.getCurrentInnings()!;
  if (innings.battingPlayerId === BOT_PLAYER_ID) {
    const metrics = session.engine.getCurrentMetrics()!;
    const botStrategy = chooseBotStrategy({
      botDifficulty: session.botDifficulty,
      runsRequired: metrics.runsRequired,
      ballsRemaining: metrics.ballsRemaining,
      wicketsRemaining: innings.maxWickets - innings.wickets,
      defensiveLeft: innings.defensiveLimit - innings.defensiveUsed,
    });
    const broadcast = session.engine.selectStrategy(BOT_PLAYER_ID, botStrategy);
    session.currentBallStrategy = botStrategy;
    activateQuestionState(session, broadcast);
  } else {
    session.phase = "STRATEGY_SELECTION";
    session.deadlineMs = strategyDeadlineMs;
    session.activeDelivery = null;
    session.userLockedTempId = null;
    session.currentBallStrategy = null;
    session.lastResult = null;
  }
}

function activateQuestionState(
  session: PracticeSession,
  broadcast: DeliveryBroadcast,
): void {
  session.phase = "QUESTION_ACTIVE";
  session.deadlineMs = broadcast.deadlineMs;
  session.activeDelivery = broadcast;
  session.userLockedTempId = null;
  session.botSubmittedThisBall = false;
  session.lastResult = null;

  const innings = session.engine.getCurrentInnings()!;
  const isUserBatting = innings.battingPlayerId === session.playerId;
  const q = findSelectedQuestion(session, innings.superOverRound, innings.inningsNumber, innings.ballsBowled);
  const botPayload = isUserBatting ? broadcast.bowlerPayload : broadcast.batterPayload;

  // Map tempIds to correctness server-side so bot plans independently before human answers
  const correctText = q.options.find((o) => o.isCorrect)?.text ?? "";
  const botOptions = botPayload.options.map((o) => ({
    tempId: o.tempId,
    isCorrect: o.text === correctText,
  }));

  session.botPlannedAnswer = planBotAnswer(
    session.botDifficulty,
    q.difficulty,
    botOptions,
    Date.now(),
    broadcast.deadlineMs,
  );
}

function syncSessionTimers(session: PracticeSession): void {
  const now = Date.now();

  if (session.phase === "TOSS_SELECTION" && session.deadlineMs && now >= session.deadlineMs) {
    callPracticeToss(session.playerId, session.matchId, "heads");
    return;
  }

  if (session.phase === "TOSS_DECISION" && session.deadlineMs && now >= session.deadlineMs) {
    session.engine.resolveTossTimeout();
    session.phase = "INNINGS_START";
    session.deadlineMs = now + 2500;
    return;
  }

  if (session.phase === "STRATEGY_SELECTION" && session.deadlineMs && now >= session.deadlineMs) {
    const broadcast = session.engine.resolveStrategyTimeout();
    session.currentBallStrategy = session.engine.getPreselectedStrategy();
    activateQuestionState(session, broadcast);
    return;
  }

  if (
    (session.phase === "QUESTION_ACTIVE" || session.phase === "ANSWER_LOCKED") &&
    session.botPlannedAnswer &&
    !session.botSubmittedThisBall &&
    now >= session.botPlannedAnswer.respondAtMs &&
    now <= (session.deadlineMs ?? now)
  ) {
    session.botSubmittedThisBall = true;
    const res = session.engine.submitAnswer(
      BOT_PLAYER_ID,
      session.botPlannedAnswer.chosenTempId,
    );
    if (res.settled && res.reveal) {
      recordSettledDelivery(session, res.reveal);
      return;
    }
  }

  if (
    (session.phase === "QUESTION_ACTIVE" || session.phase === "ANSWER_LOCKED") &&
    session.deadlineMs &&
    now >= session.deadlineMs
  ) {
    const reveal = session.engine.resolveQuestionTimeout();
    recordSettledDelivery(session, reveal);
  }
}

function recordSettledDelivery(
  session: PracticeSession,
  reveal: NonNullable<ReturnType<BrainCricketMatch["resolveQuestionTimeout"]>>,
): void {
  const ball = reveal.ballRecord;
  const innings = session.engine.getCurrentInnings()!;
  const isUserBatting = innings.battingPlayerId === session.playerId;

  const userTimedOut = isUserBatting ? ball.batterTimedOut : ball.bowlerTimedOut;
  const oppTimedOut = isUserBatting ? ball.bowlerTimedOut : ball.batterTimedOut;
  const userCorrect = isUserBatting ? ball.batterCorrect : ball.bowlerCorrect;
  const oppCorrect = isUserBatting ? ball.bowlerCorrect : ball.batterCorrect;

  if (userTimedOut) {
    if (ball.superOverRound > 0) session.userSoTimeouts += 1;
    else session.userTimeouts += 1;
  }
  if (oppTimedOut) {
    if (ball.superOverRound > 0) session.botSoTimeouts += 1;
    else session.botTimeouts += 1;
  }

  const q = findSelectedQuestion(
    session,
    ball.superOverRound,
    ball.inningsNumber,
    ball.ballNumber - 1,
  );

  const key = `${ball.superOverRound}_${ball.inningsNumber}_${ball.ballNumber}`;
  session.auditByBallKey.set(key, {
    questionText: q.text,
    correctAnswer: reveal.batterReveal.correctAnswerText,
    explanation: reveal.batterReveal.explanation,
    userOutcome: userTimedOut ? "Timeout" : userCorrect ? "Correct" : "Wrong",
    opponentOutcome: oppTimedOut ? "Timeout" : oppCorrect ? "Correct" : "Wrong",
  });

  const label = reveal.outcome.isWicket
    ? "WICKET!"
    : reveal.outcome.runs === 6
      ? "SIX!"
      : reveal.outcome.runs === 4
        ? "FOUR!"
        : reveal.outcome.runs === 3
          ? "Three runs!"
          : reveal.outcome.runs === 2
            ? "Good running!"
            : reveal.outcome.runs === 1
              ? "Quick single!"
              : "Dot ball!";

  const explanation = buildViewerDeliveryCommentary({
    strategy: ball.strategy,
    batterCorrect: ball.batterCorrect,
    bowlerCorrect: ball.bowlerCorrect,
    batterTimedOut: ball.batterTimedOut,
    bowlerTimedOut: ball.bowlerTimedOut,
    runs: reveal.outcome.runs,
    isWicket: reveal.outcome.isWicket,
    viewerIsBatter: isUserBatting,
    opponentTeamCode: session.opponentTeamCode,
  });

  session.lastResult = {
    runs: reveal.outcome.runs,
    isWicket: reveal.outcome.isWicket,
    label,
    explanation,
    reveal: isUserBatting ? reveal.batterReveal : reveal.bowlerReveal,
  };
  void registerReportableDelivery({
    playerId: session.playerId,
    deliveryId: reveal.batterReveal.deliveryId,
    questionId: q.internalQuestionId,
    matchId: session.matchId,
  });
  session.phase = "DELIVERY_RESULT";
  session.deadlineMs = null;
}

function findSelectedQuestion(
  session: PracticeSession,
  superOverRound: number,
  inningsNumber: 1 | 2,
  ballIndex: number,
) {
  if (superOverRound === 0) {
    const arr =
      inningsNumber === 1
        ? session.questionSet.normalFirstInnings
        : session.questionSet.normalSecondInnings;
    return arr[ballIndex]!;
  }
  const round = session.questionSet.superOverRounds[superOverRound - 1]!;
  const arr = inningsNumber === 1 ? round.firstInnings : round.secondInnings;
  return arr[ballIndex]!;
}

function getOwnedSession(playerId: string, matchId: string): PracticeSession {
  const session = activeMatchesById.get(matchId);
  if (!session || session.playerId !== playerId) {
    throw new AppError("Practice match not found.", 404);
  }
  return session;
}

function serializeInningsSummary(
  inn: InningsScorecard,
  session: PracticeSession,
): PracticeInningsSummary {
  const teamCode =
    inn.battingPlayerId === session.playerId
      ? session.userTeamCode
      : session.opponentTeamCode;

  const fours = inn.balls.filter((b) => !b.isWicket && b.runs === 4).length;
  const sixes = inn.balls.filter((b) => !b.isWicket && b.runs === 6).length;

  const balls: PracticeCompletedBall[] = inn.balls.map((b) => {
    const audit = session.auditByBallKey.get(
      `${b.superOverRound}_${b.inningsNumber}_${b.ballNumber}`,
    );
    return {
      ballNumber: b.ballNumber,
      overNotation: b.overNotation,
      questionText: audit?.questionText ?? "",
      strategy:
        b.strategy === "defensive"
          ? "Defensive"
          : b.strategy === "aggressive"
            ? "Aggressive"
            : "Balanced",
      userOutcome: audit?.userOutcome ?? "Wrong",
      opponentOutcome: audit?.opponentOutcome ?? "Wrong",
      correctAnswer: audit?.correctAnswer ?? "",
      explanation: audit?.explanation ?? null,
      resultLabel: b.isWicket ? "W" : String(b.runs),
      updatedScore: `${b.totalRunsAfter}/${b.totalWicketsAfter}`,
    };
  });

  const label =
    inn.superOverRound > 0
      ? `Super Over ${inn.superOverRound} (${inn.inningsNumber === 1 ? "1st" : "2nd"})`
      : inn.inningsNumber === 1
        ? "1st Innings"
        : "2nd Innings";

  return {
    label,
    battingTeamCode: teamCode,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overNotation,
    fours,
    sixes,
    balls,
  };
}

function toScorecardRow(
  stats: PlayerMatchStats,
  teamCode: string,
  timeouts: number,
  opponentWickets: number,
): PracticeTeamScorecard {
  return {
    teamCode,
    runs: stats.runs,
    ballsFaced: stats.ballsFaced,
    wicketsLost: opponentWickets,
    wicketsTaken: stats.wicketsTaken,
    fours: stats.boundaries,
    sixes: stats.sixes,
    dotBalls: stats.dotBalls,
    strikeRate: stats.strikeRate.toFixed(1),
    bowlingEconomy: stats.bowlingEconomy.toFixed(1),
    correctAnswers: stats.correctAnswers,
    incorrectAnswers: stats.incorrectAnswers,
    timeouts,
    accuracy: stats.accuracy !== null ? `${stats.accuracy}%` : "—",
    strategies: stats.strategiesUsed,
  };
}

function serializeSession(session: PracticeSession): PracticePublicState {
  const inn = session.engine.getCurrentInnings();
  const isUserBatting = inn ? inn.battingPlayerId === session.playerId : true;

  let question: PublicDeliveryPayload | null = null;
  if (
    (session.phase === "QUESTION_ACTIVE" ||
      session.phase === "ANSWER_LOCKED" ||
      session.phase === "DELIVERY_RESULT") &&
    session.activeDelivery
  ) {
    question = isUserBatting
      ? session.activeDelivery.batterPayload
      : session.activeDelivery.bowlerPayload;
  }

  const maxBalls = inn?.maxBalls ?? 6;
  const deliveries: string[] = Array.from({ length: maxBalls }, (_, idx) => {
    const b = inn?.balls[idx];
    if (!b) return "-";
    return b.isWicket ? "W" : String(b.runs);
  });

  const selectedStrategy: BattingStrategy | null =
    session.currentBallStrategy ?? session.engine.getPreselectedStrategy();

  const completedInnings = session.engine
    .getCompletedNormalInnings()
    .map((i) => serializeInningsSummary(i, session));
  const superOverInnings = session.engine
    .getCompletedSuperOverInnings()
    .map((i) => serializeInningsSummary(i, session));

  const engineResult = session.engine.getResult();
  let finalResult: PracticePublicState["finalResult"] = null;

  if (engineResult && session.phase === "MATCH_FINISHED") {
    const userNorm = session.engine.getNormalStats(session.playerId);
    const botNorm = session.engine.getNormalStats(BOT_PLAYER_ID);

    const winnerTeamCode =
      engineResult.winnerPlayerId === session.playerId
        ? session.userTeamCode
        : engineResult.winnerPlayerId === BOT_PLAYER_ID
          ? session.opponentTeamCode
          : null;

    const outcomeType = engineResult.isDraw
      ? "draw"
      : engineResult.winnerPlayerId === session.playerId
        ? "victory"
        : "defeat";

    const winnerShort = winnerTeamCode ? winnerTeamCode.toUpperCase() : "";
    const ballsRemaining = inn ? Math.max(0, inn.maxBalls - inn.ballsBowled) : 0;
    const chaseSuffix =
      (engineResult.reason === "chased_target" || engineResult.reason === "super_over_win") &&
      engineResult.margin.includes("wicket") &&
      ballsRemaining > 0
        ? ` with ${ballsRemaining} ball${ballsRemaining === 1 ? "" : "s"} remaining`
        : "";
    const headline = engineResult.isDraw
      ? "Match drawn after 3 Super Overs."
      : `${winnerShort} won ${engineResult.margin}${chaseSuffix}.`;

    const userSo = session.engine.getSuperOverStats(session.playerId);
    const botSo = session.engine.getSuperOverStats(BOT_PLAYER_ID);
    const hasSo = superOverInnings.length > 0;

    finalResult = {
      outcomeType,
      winnerTeamCode,
      headline,
      teamStats: [
        toScorecardRow(userNorm, session.userTeamCode, session.userTimeouts, botNorm.wicketsTaken),
        toScorecardRow(botNorm, session.opponentTeamCode, session.botTimeouts, userNorm.wicketsTaken),
      ],
      ...(hasSo
        ? {
            superOverStats: [
              toScorecardRow(userSo, session.userTeamCode, session.userSoTimeouts, botSo.wicketsTaken),
              toScorecardRow(botSo, session.opponentTeamCode, session.botSoTimeouts, userSo.wicketsTaken),
            ],
          }
        : {}),
    };
  }

  return {
    matchId: session.matchId,
    isPractice: true,
    category: session.category,
    difficultyMode: session.difficultyMode,
    botDifficulty: session.botDifficulty,
    userTeamCode: session.userTeamCode,
    opponentTeamCode: session.opponentTeamCode,
    phase: session.phase,
    serverNowMs: Date.now(),
    deadlineMs: session.deadlineMs,
    toss: {
      userCalledSide: session.userCalledSide,
      revealedSide: session.revealedSide,
      winner: session.tossWinner,
    },
    role: isUserBatting ? "batting" : "bowling",
    innings: {
      inningsNumber: inn?.inningsNumber ?? 1,
      superOverRound: inn?.superOverRound ?? 0,
      runs: inn?.runs ?? 0,
      wickets: inn?.wickets ?? 0,
      ballsBowled: inn?.ballsBowled ?? 0,
      maxBalls,
      maxWickets: inn?.maxWickets ?? 2,
      overNotation: inn?.overNotation ?? "0.0",
      target: inn?.target ?? null,
      defensiveLeft: inn ? inn.defensiveLimit - inn.defensiveUsed : 2,
      deliveries,
    },
    selectedStrategy,
    question,
    userAnswerLocked: session.userLockedTempId !== null,
    lockedOptionTempId: session.userLockedTempId,
    opponentAnswered: session.botSubmittedThisBall,
    lastDeliveryResult: session.lastResult,
    completedInnings,
    superOverInnings,
    finalResult,
  };
}

export function isInvalidMatchAction(err: unknown): boolean {
  return err instanceof InvalidMatchActionError;
}
