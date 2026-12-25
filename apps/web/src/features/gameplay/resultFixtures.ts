import type { TeamId } from "@/config/teams";

export type ResultPreviewKey =
  | "win_by_runs"
  | "win_by_wickets"
  | "defeat"
  | "all_out"
  | "super_over_win"
  | "draw";

export interface CompletedBallDetail {
  ballNumber: number;
  overNotation: string;
  questionText: string;
  strategy: "Defensive" | "Balanced" | "Aggressive";
  userOutcome: "Correct" | "Wrong" | "Timeout";
  opponentOutcome: "Correct" | "Wrong" | "Timeout";
  correctAnswer: string;
  explanation: string;
  resultLabel: string; // e.g. "4", "6", "W", "0"
  updatedScore: string; // e.g. "10/1"
}

export interface InningsSummary {
  label: string;
  battingTeamId: TeamId;
  runs: number;
  wickets: number;
  overs: string;
  balls: CompletedBallDetail[];
}

export interface TeamScorecardRow {
  teamId: TeamId;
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

export interface MatchResultFixture {
  outcomeType: "victory" | "defeat" | "draw";
  winnerTeamId: TeamId | null;
  headline: string;
  userTeamId: TeamId;
  opponentTeamId: TeamId;
  innings: InningsSummary[];
  superOverInnings?: InningsSummary[];
  teamStats: [TeamScorecardRow, TeamScorecardRow];
  superOverStats?: [TeamScorecardRow, TeamScorecardRow];
}

const SAMPLE_BALLS_INN1: CompletedBallDetail[] = [
  {
    ballNumber: 1,
    overNotation: "0.1",
    questionText: "How many legal deliveries are bowled in a standard cricket over?",
    strategy: "Balanced",
    userOutcome: "Correct",
    opponentOutcome: "Wrong",
    correctAnswer: "6 deliveries",
    explanation: "A standard cricket over consists of 6 legal deliveries.",
    resultLabel: "4",
    updatedScore: "4/0",
  },
  {
    ballNumber: 2,
    overNotation: "0.2",
    questionText: "Which award is presented to the leading run-scorer of an IPL season?",
    strategy: "Aggressive",
    userOutcome: "Correct",
    opponentOutcome: "Wrong",
    correctAnswer: "Orange Cap",
    explanation: "The Orange Cap goes to the highest run-scorer of each IPL season.",
    resultLabel: "6",
    updatedScore: "10/0",
  },
  {
    ballNumber: 3,
    overNotation: "0.3",
    questionText: "How many stumps stand at each end of a cricket pitch?",
    strategy: "Defensive",
    userOutcome: "Wrong",
    opponentOutcome: "Correct",
    correctAnswer: "3 stumps",
    explanation: "Each wicket consists of 3 vertical stumps.",
    resultLabel: "0",
    updatedScore: "10/0",
  },
  {
    ballNumber: 4,
    overNotation: "0.4",
    questionText: "Which franchise won the inaugural 2008 IPL season?",
    strategy: "Balanced",
    userOutcome: "Correct",
    opponentOutcome: "Correct",
    correctAnswer: "Rajasthan Royals",
    explanation: "Rajasthan Royals won the inaugural 2008 IPL title.",
    resultLabel: "2",
    updatedScore: "12/0",
  },
  {
    ballNumber: 5,
    overNotation: "0.5",
    questionText: "What does LBW stand for in cricket?",
    strategy: "Aggressive",
    userOutcome: "Wrong",
    opponentOutcome: "Correct",
    correctAnswer: "Leg Before Wicket",
    explanation: "LBW stands for Leg Before Wicket.",
    resultLabel: "W",
    updatedScore: "12/1",
  },
  {
    ballNumber: 6,
    overNotation: "1.0",
    questionText: "Which award is presented to the leading wicket-taker of an IPL season?",
    strategy: "Balanced",
    userOutcome: "Correct",
    opponentOutcome: "Wrong",
    correctAnswer: "Purple Cap",
    explanation: "The Purple Cap is awarded to the top wicket-taker.",
    resultLabel: "4",
    updatedScore: "16/1",
  },
];

const SAMPLE_BALLS_INN2: CompletedBallDetail[] = [
  {
    ballNumber: 1,
    overNotation: "0.1",
    questionText: "Which city is home to the Wankhede Stadium?",
    strategy: "Aggressive",
    userOutcome: "Wrong",
    opponentOutcome: "Correct",
    correctAnswer: "Mumbai",
    explanation: "Wankhede Stadium is located in Mumbai.",
    resultLabel: "6",
    updatedScore: "6/0",
  },
  {
    ballNumber: 2,
    overNotation: "0.2",
    questionText: "Which country won the 2024 ICC Men's T20 World Cup?",
    strategy: "Balanced",
    userOutcome: "Correct",
    opponentOutcome: "Wrong",
    correctAnswer: "India",
    explanation: "India won the 2024 T20 World Cup in Barbados.",
    resultLabel: "W",
    updatedScore: "6/1",
  },
  {
    ballNumber: 3,
    overNotation: "0.3",
    questionText: "Which franchise won the 2024 IPL final in Chennai?",
    strategy: "Balanced",
    userOutcome: "Correct",
    opponentOutcome: "Correct",
    correctAnswer: "Kolkata Knight Riders",
    explanation: "KKR defeated SRH in the IPL 2024 final.",
    resultLabel: "2",
    updatedScore: "8/1",
  },
  {
    ballNumber: 4,
    overNotation: "0.4",
    questionText: "What is the standard length of a cricket pitch between bowling creases?",
    strategy: "Balanced",
    userOutcome: "Wrong",
    opponentOutcome: "Correct",
    correctAnswer: "22 yards",
    explanation: "A cricket pitch measures 22 yards.",
    resultLabel: "4",
    updatedScore: "12/1",
  },
];

export const RESULT_FIXTURES: Record<ResultPreviewKey, MatchResultFixture> = {
  win_by_runs: {
    outcomeType: "victory",
    winnerTeamId: "rcb",
    headline: "RCB won by 4 runs.",
    userTeamId: "rcb",
    opponentTeamId: "csk",
    innings: [
      { label: "1st Innings", battingTeamId: "rcb", runs: 16, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN1 },
      { label: "2nd Innings", battingTeamId: "csk", runs: 12, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN2 },
    ],
    teamStats: [
      {
        teamId: "rcb",
        runs: 16,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 2,
        sixes: 1,
        dotBalls: 2,
        strikeRate: "266.7",
        bowlingEconomy: "12.0",
        correctAnswers: 7,
        incorrectAnswers: 3,
        timeouts: 0,
        accuracy: "70%",
        strategies: { defensive: 1, balanced: 3, aggressive: 2 },
      },
      {
        teamId: "csk",
        runs: 12,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 1,
        sixes: 1,
        dotBalls: 1,
        strikeRate: "200.0",
        bowlingEconomy: "16.0",
        correctAnswers: 5,
        incorrectAnswers: 4,
        timeouts: 1,
        accuracy: "50%",
        strategies: { defensive: 1, balanced: 4, aggressive: 1 },
      },
    ],
  },
  win_by_wickets: {
    outcomeType: "victory",
    winnerTeamId: "csk",
    headline: "CSK won by 1 wicket with 2 balls remaining.",
    userTeamId: "csk",
    opponentTeamId: "rcb",
    innings: [
      { label: "1st Innings", battingTeamId: "rcb", runs: 11, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN1.slice(0, 4) },
      { label: "2nd Innings", battingTeamId: "csk", runs: 12, wickets: 1, overs: "0.4", balls: SAMPLE_BALLS_INN2 },
    ],
    teamStats: [
      {
        teamId: "csk",
        runs: 12,
        ballsFaced: 4,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 1,
        sixes: 1,
        dotBalls: 2,
        strikeRate: "300.0",
        bowlingEconomy: "11.0",
        correctAnswers: 6,
        incorrectAnswers: 2,
        timeouts: 0,
        accuracy: "75%",
        strategies: { defensive: 0, balanced: 3, aggressive: 1 },
      },
      {
        teamId: "rcb",
        runs: 11,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 1,
        sixes: 0,
        dotBalls: 0,
        strikeRate: "183.3",
        bowlingEconomy: "18.0",
        correctAnswers: 4,
        incorrectAnswers: 4,
        timeouts: 0,
        accuracy: "50%",
        strategies: { defensive: 2, balanced: 3, aggressive: 1 },
      },
    ],
  },
  defeat: {
    outcomeType: "defeat",
    winnerTeamId: "csk",
    headline: "CSK won by 6 runs.",
    userTeamId: "rcb",
    opponentTeamId: "csk",
    innings: [
      { label: "1st Innings", battingTeamId: "csk", runs: 18, wickets: 0, overs: "1.0", balls: SAMPLE_BALLS_INN1 },
      { label: "2nd Innings", battingTeamId: "rcb", runs: 12, wickets: 2, overs: "0.5", balls: SAMPLE_BALLS_INN2 },
    ],
    teamStats: [
      {
        teamId: "rcb",
        runs: 12,
        ballsFaced: 5,
        wicketsLost: 2,
        wicketsTaken: 0,
        fours: 1,
        sixes: 1,
        dotBalls: 1,
        strikeRate: "240.0",
        bowlingEconomy: "18.0",
        correctAnswers: 4,
        incorrectAnswers: 6,
        timeouts: 1,
        accuracy: "36%",
        strategies: { defensive: 0, balanced: 2, aggressive: 3 },
      },
      {
        teamId: "csk",
        runs: 18,
        ballsFaced: 6,
        wicketsLost: 0,
        wicketsTaken: 2,
        fours: 2,
        sixes: 1,
        dotBalls: 2,
        strikeRate: "300.0",
        bowlingEconomy: "14.4",
        correctAnswers: 8,
        incorrectAnswers: 3,
        timeouts: 0,
        accuracy: "73%",
        strategies: { defensive: 1, balanced: 3, aggressive: 2 },
      },
    ],
  },
  all_out: {
    outcomeType: "victory",
    winnerTeamId: "rcb",
    headline: "RCB won by 10 runs (all out).",
    userTeamId: "rcb",
    opponentTeamId: "csk",
    innings: [
      { label: "1st Innings", battingTeamId: "rcb", runs: 16, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN1 },
      { label: "2nd Innings", battingTeamId: "csk", runs: 6, wickets: 2, overs: "0.2", balls: SAMPLE_BALLS_INN2.slice(0, 2) },
    ],
    teamStats: [
      {
        teamId: "rcb",
        runs: 16,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 2,
        fours: 2,
        sixes: 1,
        dotBalls: 0,
        strikeRate: "266.7",
        bowlingEconomy: "18.0",
        correctAnswers: 6,
        incorrectAnswers: 2,
        timeouts: 0,
        accuracy: "75%",
        strategies: { defensive: 1, balanced: 3, aggressive: 2 },
      },
      {
        teamId: "csk",
        runs: 6,
        ballsFaced: 2,
        wicketsLost: 2,
        wicketsTaken: 1,
        fours: 0,
        sixes: 1,
        dotBalls: 1,
        strikeRate: "300.0",
        bowlingEconomy: "16.0",
        correctAnswers: 2,
        incorrectAnswers: 5,
        timeouts: 1,
        accuracy: "25%",
        strategies: { defensive: 0, balanced: 1, aggressive: 1 },
      },
    ],
  },
  super_over_win: {
    outcomeType: "victory",
    winnerTeamId: "rcb",
    headline: "RCB won in the Super Over by 1 wicket.",
    userTeamId: "rcb",
    opponentTeamId: "csk",
    innings: [
      { label: "1st Innings", battingTeamId: "rcb", runs: 12, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN1 },
      { label: "2nd Innings", battingTeamId: "csk", runs: 12, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN2 },
    ],
    superOverInnings: [
      { label: "Super Over (1st)", battingTeamId: "csk", runs: 6, wickets: 0, overs: "0.3", balls: SAMPLE_BALLS_INN2.slice(0, 3) },
      { label: "Super Over (2nd)", battingTeamId: "rcb", runs: 8, wickets: 0, overs: "0.2", balls: SAMPLE_BALLS_INN1.slice(0, 2) },
    ],
    teamStats: [
      {
        teamId: "rcb",
        runs: 12,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 1,
        sixes: 1,
        dotBalls: 1,
        strikeRate: "200.0",
        bowlingEconomy: "12.0",
        correctAnswers: 6,
        incorrectAnswers: 4,
        timeouts: 0,
        accuracy: "60%",
        strategies: { defensive: 1, balanced: 3, aggressive: 2 },
      },
      {
        teamId: "csk",
        runs: 12,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 1,
        sixes: 1,
        dotBalls: 1,
        strikeRate: "200.0",
        bowlingEconomy: "12.0",
        correctAnswers: 6,
        incorrectAnswers: 4,
        timeouts: 0,
        accuracy: "60%",
        strategies: { defensive: 1, balanced: 3, aggressive: 2 },
      },
    ],
    superOverStats: [
      {
        teamId: "rcb",
        runs: 8,
        ballsFaced: 2,
        wicketsLost: 0,
        wicketsTaken: 0,
        fours: 1,
        sixes: 0,
        dotBalls: 1,
        strikeRate: "400.0",
        bowlingEconomy: "12.0",
        correctAnswers: 4,
        incorrectAnswers: 1,
        timeouts: 0,
        accuracy: "80%",
        strategies: { defensive: 0, balanced: 1, aggressive: 1 },
      },
      {
        teamId: "csk",
        runs: 6,
        ballsFaced: 3,
        wicketsLost: 0,
        wicketsTaken: 0,
        fours: 0,
        sixes: 1,
        dotBalls: 0,
        strikeRate: "200.0",
        bowlingEconomy: "24.0",
        correctAnswers: 2,
        incorrectAnswers: 3,
        timeouts: 0,
        accuracy: "40%",
        strategies: { defensive: 1, balanced: 1, aggressive: 1 },
      },
    ],
  },
  draw: {
    outcomeType: "draw",
    winnerTeamId: null,
    headline: "Match drawn after 3 Super Overs.",
    userTeamId: "rcb",
    opponentTeamId: "csk",
    innings: [
      { label: "1st Innings", battingTeamId: "rcb", runs: 12, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN1 },
      { label: "2nd Innings", battingTeamId: "csk", runs: 12, wickets: 1, overs: "1.0", balls: SAMPLE_BALLS_INN2 },
    ],
    superOverInnings: [
      { label: "Super Over 3 (1st)", battingTeamId: "rcb", runs: 4, wickets: 0, overs: "0.3", balls: SAMPLE_BALLS_INN1.slice(0, 3) },
      { label: "Super Over 3 (2nd)", battingTeamId: "csk", runs: 4, wickets: 0, overs: "0.3", balls: SAMPLE_BALLS_INN2.slice(0, 3) },
    ],
    teamStats: [
      {
        teamId: "rcb",
        runs: 12,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 1,
        sixes: 1,
        dotBalls: 1,
        strikeRate: "200.0",
        bowlingEconomy: "12.0",
        correctAnswers: 6,
        incorrectAnswers: 4,
        timeouts: 0,
        accuracy: "60%",
        strategies: { defensive: 1, balanced: 3, aggressive: 2 },
      },
      {
        teamId: "csk",
        runs: 12,
        ballsFaced: 6,
        wicketsLost: 1,
        wicketsTaken: 1,
        fours: 1,
        sixes: 1,
        dotBalls: 1,
        strikeRate: "200.0",
        bowlingEconomy: "12.0",
        correctAnswers: 6,
        incorrectAnswers: 4,
        timeouts: 0,
        accuracy: "60%",
        strategies: { defensive: 1, balanced: 3, aggressive: 2 },
      },
    ],
  },
};
