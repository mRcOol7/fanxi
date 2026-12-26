import { HealthState } from "../enums";

export interface ServiceHealth {
  status: HealthState;
  latencyMs?: number;
  message?: string;
}

export interface HealthCheckResponse {
  status: HealthState;
  timestamp: string;
  uptimeSeconds: number;
  services: {
    backend: ServiceHealth;
    postgres: ServiceHealth;
    redis: ServiceHealth;
  };
}

export interface SocketAuthPayload {
  clientVersion?: string;
}

export interface PublicTeam {
  code: string;
  shortName: string;
  fullName: string;
  logoPath: string;
  primaryColor: string;
  isActive: boolean;
}

export interface PublicPlayerRecentOutcome {
  matchId: string;
  result: "win" | "loss" | "draw";
  delta: number;
  newRating: number;
  opponentTeamCode: string;
  completedAt: string;
}

export interface PlayerMatchRatingChange {
  oldRating: number;
  newRating: number;
  delta: number;
  oldLevel: string;
  newLevel: string;
  promoted: boolean;
  kFactor: number;
  matchResult: "win" | "loss" | "draw";
  isForfeit: boolean;
  multiplier: number;
}

export interface TeamPeriodContributionSnapshot {
  periodType: "SEASON" | "WEEK" | "ALL_TIME";
  periodKey: string;
  oldAdjustedRating: number;
  newAdjustedRating: number;
  roundedOldAdjusted: number;
  roundedNewAdjusted: number;
  roundedDelta: number;
  matchesPlayed: number;
  qualificationThreshold: number;
  isProvisional: boolean;
}

export interface TeamMatchContribution {
  status: "applied" | "excluded";
  teamCode: string;
  exclusionReason: string | null;
  dailyLimit: number;
  season: TeamPeriodContributionSnapshot | null;
  week: TeamPeriodContributionSnapshot | null;
  allTime: TeamPeriodContributionSnapshot | null;
}

export type TeamLeaderboardPeriodParam = "season" | "week" | "all-time";

export interface TeamLeaderboardOutcome {
  result: "win" | "loss" | "draw";
  opponentTeamCode: string;
  adjustedDelta: number;
  completedAt: string;
}

export interface TeamLeaderboardRow {
  rank: number | null;
  teamCode: string;
  shortName: string;
  fullName: string;
  logoPath: string;
  primaryColor: string;
  status: "qualified" | "provisional" | "unranked";
  adjustedRating: number;
  roundedRating: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
  accuracy: number | null;
  currentStreak: number;
  bestStreak: number;
  qualificationThreshold: number;
  qualificationProgress: number;
  recentOutcomes: TeamLeaderboardOutcome[];
}

export interface TeamLeaderboardResponse {
  period: TeamLeaderboardPeriodParam;
  periodType: "SEASON" | "WEEK" | "ALL_TIME";
  periodKey: string;
  displayName: string;
  startsAtMs: number | null;
  endsAtMs: number | null;
  serverNowMs: number;
  totalMatches: number;
  qualificationThreshold: number;
  thresholds: {
    season: number;
    week: number;
    allTime: number;
  };
  dailyLimit: number;
  teams: TeamLeaderboardRow[];
}

export interface TeamFanLeaderboardEntry {
  rank: number;
  fanNumber: number;
  fanLabel: string;
  rating: number;
  level: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
  accuracy: number | null;
  isYou: boolean;
}

export interface TeamFanLeaderboardViewer {
  fanNumber: number;
  fanLabel: string;
  isMemberOfTeam: boolean;
  qualified: boolean;
  rank: number | null;
  inTop100: boolean;
  rating: number;
  level: string;
  matchesPlayed: number;
  matchesRemaining: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
  accuracy: number | null;
}

export interface TeamFanLeaderboardResponse {
  team: {
    code: string;
    shortName: string;
    fullName: string;
    logoPath: string;
    primaryColor: string;
  };
  category: string;
  minMatchesRequired: number;
  totalQualifiedFans: number;
  serverNowMs: number;
  fans: TeamFanLeaderboardEntry[];
  viewer: TeamFanLeaderboardViewer | null;
}

export interface TeamRivalSummaryRow {
  opponentCode: string;
  opponentShortName: string;
  opponentFullName: string;
  opponentLogoPath: string;
  opponentPrimaryColor: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
}

export interface TeamRivalsListResponse {
  period: TeamLeaderboardPeriodParam;
  periodType: "SEASON" | "WEEK" | "ALL_TIME";
  periodKey: string;
  displayName: string;
  startsAtMs: number | null;
  endsAtMs: number | null;
  serverNowMs: number;
  team: {
    code: string;
    shortName: string;
    fullName: string;
    logoPath: string;
    primaryColor: string;
  };
  rivals: TeamRivalSummaryRow[];
}

export interface HeadToHeadTeamStats {
  teamCode: string;
  shortName: string;
  fullName: string;
  logoPath: string;
  primaryColor: string;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
  accuracy: number | null;
  highestScore: number | null;
  averageScore: number | null;
  superOverWins: number;
  currentStreak: number;
  bestStreak: number;
}

export interface HeadToHeadCategoryBreakdown {
  category: string;
  matches: number;
  teamWins: number;
  opponentWins: number;
  draws: number;
}

export interface HeadToHeadEncounter {
  matchId: string;
  completedAt: string;
  category: string;
  difficultyMode: string;
  teamScore: string | null;
  opponentScore: string | null;
  winnerTeamCode: string | null;
  isSuperOver: boolean;
  isForfeit: boolean;
  headline: string;
}

export interface TeamHeadToHeadResponse {
  period: TeamLeaderboardPeriodParam;
  periodType: "SEASON" | "WEEK" | "ALL_TIME";
  periodKey: string;
  displayName: string;
  startsAtMs: number | null;
  endsAtMs: number | null;
  serverNowMs: number;
  totalEncounters: number;
  draws: number;
  team: HeadToHeadTeamStats;
  opponent: HeadToHeadTeamStats;
  categoryBreakdown: HeadToHeadCategoryBreakdown[];
  recentEncounters: HeadToHeadEncounter[];
}

export interface SeasonChampionSummary {
  teamCode: string;
  shortName: string;
  fullName: string;
  logoPath: string;
  finalRank: number;
  roundedRating: number;
  adjustedRating: number;
  matchesPlayed: number;
  accuracy: number | null;
}

export interface SeasonArchiveSummary {
  seasonId: string;
  displayName: string;
  startsAt: string;
  endsAt: string;
  qualificationThreshold: number;
  totalMatches: number;
  hasChampion: boolean;
  finalizedAt: string;
  champions: SeasonChampionSummary[];
}

export interface ChampionshipRecordRow {
  teamCode: string;
  shortName: string;
  fullName: string;
  logoPath: string;
  championships: number;
  runnerUps: number;
  thirdPlaceFinishes: number;
  topThreeFinishes: number;
  bestFinalRating: number | null;
}

export interface HallOfFameResponse {
  currentSeason: {
    seasonId: string;
    displayName: string;
    endsAtMs: number;
    serverNowMs: number;
    qualificationThreshold: number;
  };
  seasons: SeasonArchiveSummary[];
  championshipRecords: ChampionshipRecordRow[];
}

export interface PaginatedSeasonsResponse {
  page: number;
  limit: number;
  totalSeasons: number;
  totalPages: number;
  seasons: SeasonArchiveSummary[];
}

export interface SeasonStandingRow {
  teamCode: string;
  shortName: string;
  fullName: string;
  logoPath: string;
  finalRank: number | null;
  award: "champion" | "runner_up" | "third_place" | null;
  qualificationStatus: "qualified" | "provisional" | "unranked";
  rawRating: number;
  adjustedRating: number;
  roundedRating: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
  accuracy: number | null;
  currentStreak: number;
  bestStreak: number;
}

export interface SeasonArchiveDetailResponse {
  season: {
    seasonId: string;
    displayName: string;
    startsAt: string;
    endsAt: string;
    qualificationThreshold: number;
    totalMatches: number;
    hasChampion: boolean;
    finalizedAt: string;
  };
  standings: SeasonStandingRow[];
  previousSeasonId: string | null;
  nextSeasonId: string | null;
}

export interface ChampionshipRecordsResponse {
  records: ChampionshipRecordRow[];
}

export type HistoryMatchTypeFilter = "all" | "ranked" | "friendly" | "rematch";
export type HistoryOutcomeFilter = "all" | "win" | "loss" | "draw";
export type RatingChartRange = "10" | "25" | "50" | "all";

export interface PlayerMatchHistoryItem {
  matchId: string;
  completedAt: string;
  matchType: "ranked" | "friendly" | "rematch";
  rankedEligible: boolean;
  category: string;
  difficultyMode: string;
  yourTeamCode: string;
  opponentTeamCode: string;
  outcome: "victory" | "defeat" | "draw";
  yourScore: string | null;
  opponentScore: string | null;
  headline: string;
  ratingChange: {
    oldRating: number;
    newRating: number;
    delta: number;
  } | null;
}

export interface PlayerMatchHistoryResponse {
  page: number;
  limit: number;
  totalMatches: number;
  totalPages: number;
  items: PlayerMatchHistoryItem[];
}

export interface RatingProgressionPoint {
  matchId: string;
  index: number;
  oldRating: number;
  newRating: number;
  delta: number;
  matchResult: "win" | "loss" | "draw";
  opponentTeamCode: string;
  completedAt: string;
}

export interface PlayerCategoryPerformanceRow {
  category: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  accuracy: number | null;
}

export interface PlayerOpponentPerformanceRow {
  opponentTeamCode: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
}

export interface PlayerAnalyticsResponse {
  category: string;
  range: RatingChartRange;
  rankedSummary: {
    rating: number;
    level: string;
    highestRating: number;
    matchesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    winPercentage: number | null;
    accuracy: number | null;
    currentStreak: number;
    bestStreak: number;
  };
  cricketSummary: {
    totalMatches: number;
    highestInningsScore: number | null;
    averageRunsScored: number | null;
    totalFours: number;
    totalSixes: number;
    totalWicketsTaken: number;
    batting: {
      runs: number;
      ballsFaced: number;
      strikeRate: number | null;
    };
    bowling: {
      ballsBowled: number;
      runsConceded: number;
      wicketsTaken: number;
      economy: number | null;
    };
  };
  ratingProgression: RatingProgressionPoint[];
  byCategory: PlayerCategoryPerformanceRow[];
  byOpponentTeam: PlayerOpponentPerformanceRow[];
}

export interface PublicPlayerStats {
  fanNumber: number;
  fanLabel: string;
  selectedTeamCode: string | null;
  selectedTeamName: string | null;
  category: string;
  rating: number;
  level: string;
  teamRank: number | null;
  qualificationMinMatches: number;
  highestRating: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number | null;
  accuracy: number | null;
  currentStreak: number;
  bestStreak: number;
  correctAnswers: number;
  incorrectAnswers: number;
  timeouts: number;
  recentOutcomes: PublicPlayerRecentOutcome[];
  teamLockedForSeason: boolean;
  seasonId: string;
}

export interface PublicPlayerPreferences {
  category: string;
  difficulty: string;
  soundEnabled: boolean;
  language: string;
  tutorialCompleted: boolean;
}

export interface AnonymousSessionResponse {
  authenticated: boolean;
  csrfToken: string;
  stats: PublicPlayerStats;
  preferences: PublicPlayerPreferences;
}

export interface TeamsListResponse {
  teams: PublicTeam[];
}

export interface SelectTeamRequest {
  teamCode: string;
}

export interface UpdatePreferencesRequest {
  category?: string;
  difficulty?: string;
  soundEnabled?: boolean;
  language?: string;
  tutorialCompleted?: boolean;
}

/**
 * Safe public delivery types — never include answer keys, permanent option IDs,
 * source internals, or explanations prior to delivery closure.
 */
export interface PublicDeliveryOption {
  tempId: string;
  text: string;
}

export interface PublicDeliveryPayload {
  deliveryId: string;
  inningsNumber: 1 | 2;
  ballNumber: number;
  category: string;
  difficulty: "easy" | "medium" | "hard";
  language: string;
  questionText: string;
  options: PublicDeliveryOption[];
  issuedAt: string;
}

export interface PublicDeliveryRevealPayload {
  deliveryId: string;
  correctOptionTempId: string;
  correctAnswerText: string;
  explanation: string | null;
}

export type BotDifficulty = "beginner" | "intermediate" | "expert";

export interface PracticeCategoryAvailability {
  category: string;
  standardReady: boolean;
  advancedReady: boolean;
}

export interface PracticeSetupRequest {
  opponentTeamCode: string; // team code or "random"
  botDifficulty: BotDifficulty;
  category: string;
  difficultyMode: "Standard" | "Advanced";
}

export type PracticePhase =
  | "TOSS_SELECTION"
  | "TOSS_DECISION"
  | "INNINGS_START"
  | "STRATEGY_SELECTION"
  | "QUESTION_ACTIVE"
  | "ANSWER_LOCKED"
  | "DELIVERY_RESULT"
  | "INNINGS_BREAK"
  | "SUPER_OVER"
  | "MATCH_FINISHED";

export interface PracticeCompletedBall {
  ballNumber: number;
  overNotation: string;
  questionText: string;
  strategy: "Defensive" | "Balanced" | "Aggressive";
  userOutcome: "Correct" | "Wrong" | "Timeout";
  opponentOutcome: "Correct" | "Wrong" | "Timeout";
  correctAnswer: string;
  explanation: string | null;
  resultLabel: string;
  updatedScore: string;
}

export interface PracticeInningsSummary {
  label: string;
  battingTeamCode: string;
  runs: number;
  wickets: number;
  overs: string;
  fours: number;
  sixes: number;
  balls: PracticeCompletedBall[];
}

export interface PracticeTeamScorecard {
  teamCode: string;
  runs: number;
  ballsFaced: number;
  wicketsLost: number;
  wicketsTaken: number;
  fours: number;
  sixes: number;
  dotBalls: number;
  strikeRate: string;
  bowlingEconomy: string;
  correctAnswers: number;
  incorrectAnswers: number;
  timeouts: number;
  accuracy: string;
  strategies: { defensive: number; balanced: number; aggressive: number };
}

export interface PracticePublicState {
  matchId: string;
  isPractice: true;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  botDifficulty: BotDifficulty;
  userTeamCode: string;
  opponentTeamCode: string;
  phase: PracticePhase;
  serverNowMs: number;
  deadlineMs: number | null;
  toss: {
    userCalledSide: "heads" | "tails" | null;
    revealedSide: "heads" | "tails" | null;
    winner: "user" | "bot" | null;
  };
  role: "batting" | "bowling";
  innings: {
    inningsNumber: 1 | 2;
    superOverRound: number;
    runs: number;
    wickets: number;
    ballsBowled: number;
    maxBalls: number;
    maxWickets: number;
    overNotation: string;
    target: number | null;
    defensiveLeft: number;
    deliveries: string[];
  };
  selectedStrategy: "defensive" | "balanced" | "aggressive" | null;
  question: PublicDeliveryPayload | null;
  userAnswerLocked: boolean;
  lockedOptionTempId: string | null;
  opponentAnswered: boolean;
  lastDeliveryResult: {
    runs: number;
    isWicket: boolean;
    label: string;
    explanation: string;
    reveal: PublicDeliveryRevealPayload;
  } | null;
  completedInnings: PracticeInningsSummary[];
  superOverInnings: PracticeInningsSummary[];
  finalResult: {
    outcomeType: "victory" | "defeat" | "draw";
    winnerTeamCode: string | null;
    headline: string;
    teamStats: [PracticeTeamScorecard, PracticeTeamScorecard];
    superOverStats?: [PracticeTeamScorecard, PracticeTeamScorecard];
  } | null;
}

export interface PresenceSnapshot {
  onlinePlayers: number;
  searchingPlayers: number;
  activeMatches: number;
  byTeam: Record<string, number>;
}

export interface JoinQueuePayload {
  category: string;
  difficultyMode: "Standard" | "Advanced";
}

export interface QueueJoinedPayload {
  category: string;
  difficultyMode: "Standard" | "Advanced";
  teamCode: string;
  rating: number;
  joinedAtMs: number;
}

export interface QueueStatusPayload {
  elapsedSeconds: number;
  ratingWindowLabel: string;
  showFallbackOptions: boolean;
}

export interface MatchFoundPayload {
  matchId: string;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  you: {
    teamCode: string;
    rating: number;
  };
  opponent: {
    teamCode: string;
    rating: number;
  };
}

export type CoinSide = "heads" | "tails";
export type BatBowlChoice = "bat" | "bowl";

export type MultiplayerMatchPhase =
  | "WAITING_FOR_PLAYERS"
  | "MATCH_INTRO"
  | "TOSS_CALL"
  | "COIN_SPIN"
  | "BAT_BOWL_DECISION"
  | "FIRST_INNINGS_READY"
  | "INNINGS_BREAK"
  | "SUPER_OVER_INTRO"
  | "STRATEGY_SELECTION"
  | "QUESTION_ACTIVE"
  | "DELIVERY_ANIMATING"
  | "DELIVERY_RESULT"
  | "MATCH_FINISHED"
  | "CANCELLED";

export interface MultiplayerCompletedBall {
  ballNumber: number;
  overNotation: string;
  category: string;
  questionText: string;
  strategy: "Defensive" | "Balanced" | "Aggressive";
  userOutcome: "Correct" | "Wrong" | "Timeout";
  opponentOutcome: "Correct" | "Wrong" | "Timeout";
  userSelectedAnswer: string | null;
  opponentSelectedAnswer: string | null;
  correctAnswer: string;
  explanation: string | null;
  resultLabel: string;
  updatedScore: string;
}

export interface MultiplayerInningsSummary {
  label: string;
  inningsNumber: 1 | 2;
  superOverRound: number;
  battingTeamCode: string;
  bowlingTeamCode: string;
  runs: number;
  wickets: number;
  ballsBowled: number;
  overs: string;
  fours: number;
  sixes: number;
  target: number | null;
  balls: MultiplayerCompletedBall[];
}

export interface MultiplayerRematchState {
  status: "idle" | "sent" | "received" | "declined" | "expired" | "accepted";
  expiresAtMs: number | null;
  newMatchId: string | null;
  message: string | null;
}

export type MultiplayerOutcomePreset =
  | "dot"
  | "single"
  | "double"
  | "triple"
  | "four"
  | "six"
  | "wicket";

export interface MultiplayerInningsPlayerStats {
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  dotBalls: number;
  wicketsTaken: number;
  runsConceded: number;
  ballsBowled: number;
  correctAnswers: number;
  incorrectAnswers: number;
  timeouts: number;
}

export interface MultiplayerDeliveryPublicState {
  ballNumber: number;
  selectedStrategy: "defensive" | "balanced" | "aggressive" | null;
  question: PublicDeliveryPayload | null;
  maxQuestionSeconds: number;
  youAnswered: boolean;
  youLockedTempId: string | null;
  youTimedOut: boolean;
  opponentAnswered: boolean;
  animationStartAtMs: number | null;
  revealAtMs: number | null;
  outcomePreset: MultiplayerOutcomePreset | null;
  reveal: {
    runs: number;
    isWicket: boolean;
    label: string;
    batterCorrect: boolean;
    bowlerCorrect: boolean;
    batterTimedOut: boolean;
    bowlerTimedOut: boolean;
    correctOptionTempId: string;
    correctAnswerText: string;
    explanation: string | null;
    commentary: string;
  } | null;
}

export type MultiplayerCompletionReason =
  | "normal"
  | "intentional_leave"
  | "disconnect_timeout"
  | "both_disconnected"
  | "server_error";

export interface MultiplayerConnectionStatus {
  opponentConnected: boolean;
  opponentReconnectDeadlineAtMs: number | null;
  youReconnectDeadlineAtMs: number | null;
}

export interface MultiplayerMatchStatePayload {
  matchId: string;
  matchType: "random" | "rematch" | "friend";
  isFriendMatch: boolean;
  rankedEligible: boolean;
  phase: MultiplayerMatchPhase;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  serverNowMs: number;
  phaseDeadlineAtMs: number | null;
  you: {
    teamCode: string;
    rating: number;
    ready: boolean;
  };
  opponent: {
    teamCode: string;
    rating: number;
    ready: boolean;
  };
  toss: {
    youAreCaller: boolean;
    callerTeamCode: string;
    calledSide: CoinSide | null;
    coinResult: CoinSide | null;
    youWonToss: boolean | null;
    winnerTeamCode: string | null;
    animationStartAtMs: number | null;
    decisionDeadlineAtMs: number | null;
    decision: BatBowlChoice | null;
  } | null;
  innings: {
    number: 1 | 2;
    superOverRound: number;
    maxBalls: number;
    maxWickets: number;
    battingTeamCode: string;
    bowlingTeamCode: string;
    localRole: "batting" | "bowling";
    runs: number;
    wickets: number;
    ballsBowled: number;
    ballsRemaining: number;
    wicketsRemaining: number;
    defensiveLeft: number;
    target: number | null;
    deliveries: string[];
    youStats: MultiplayerInningsPlayerStats;
    opponentStats: MultiplayerInningsPlayerStats;
  } | null;
  completedInnings: MultiplayerInningsSummary[];
  delivery: MultiplayerDeliveryPublicState | null;
  finalResult: {
    outcomeType: "victory" | "defeat" | "draw";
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
    forfeitByYou: boolean | null;
    winnerRatingMultiplier: number;
    loserRatingMultiplier: number;
    ratingChanges: {
      you: PlayerMatchRatingChange | null;
      opponent: PlayerMatchRatingChange | null;
    } | null;
    teamContribution: TeamMatchContribution | null;
    teamStats: [PracticeTeamScorecard, PracticeTeamScorecard];
    superOverStats?: [PracticeTeamScorecard, PracticeTeamScorecard];
  } | null;
  connection: MultiplayerConnectionStatus;
  rematch: MultiplayerRematchState | null;
  cancellationReason: string | null;
}

export type FriendRoomStatus =
  | "WAITING_FOR_FRIEND"
  | "CONNECTED"
  | "BOTH_PLAYERS_READY"
  | "MATCH_STARTING"
  | "CANCELLED"
  | "EXPIRED";

export interface FriendRoomPlayerPublic {
  teamCode: string;
  connected: boolean;
  ready: boolean;
}

export interface FriendRoomPublicState {
  roomCode: string;
  status: FriendRoomStatus;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  rankedEligible: false;
  expiresAtMs: number;
  serverNowMs: number;
  viewerRole: "host" | "guest" | "preview";
  host: FriendRoomPlayerPublic;
  guest: FriendRoomPlayerPublic | null;
  matchId: string | null;
  cancellationReason: string | null;
}
