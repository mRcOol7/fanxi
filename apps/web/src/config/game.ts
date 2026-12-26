export const PRIMARY_CATEGORIES = [
  "Mixed",
  "General Knowledge",
  "Cricket",
  "IPL",
] as const;

export const MORE_CATEGORIES = [
  "Indian GK",
  "Mathematics",
  "Science",
  "Geography",
  "History",
  "Technology",
  "Reasoning",
  "Entertainment",
  "Sports",
] as const;

export const QUIZ_CATEGORIES = [...PRIMARY_CATEGORIES, ...MORE_CATEGORIES] as const;

export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];

export const DIFFICULTY_LEVELS = ["Standard", "Advanced"] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const RANKING_PERIODS = ["Season", "This Week", "All Time"] as const;
export type RankingPeriod = (typeof RANKING_PERIODS)[number];

export const LANGUAGES = [
  { code: "en", label: "EN" },
  { code: "hi", label: "HI" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export type InfoModalTopic = "how-to-play" | "fair-play" | "privacy";

export interface ScoringMatrixRow {
  batter: "Correct" | "Wrong";
  bowler: "Correct" | "Wrong";
  defensive: string;
  balanced: string;
  aggressive: string;
}

export const SCORING_MATRIX: readonly ScoringMatrixRow[] = [
  { batter: "Correct", bowler: "Correct", defensive: "1", balanced: "2", aggressive: "3" },
  { batter: "Correct", bowler: "Wrong", defensive: "2", balanced: "4", aggressive: "6" },
  { batter: "Wrong", bowler: "Correct", defensive: "0", balanced: "W", aggressive: "W" },
  { batter: "Wrong", bowler: "Wrong", defensive: "0", balanced: "0", aggressive: "W" },
] as const;

export const HOW_TO_PLAY_RULES: readonly string[] = [
  "W means wicket.",
  "Two defensive uses per innings.",
  "Six balls and two wickets per player.",
  "Both players answer simultaneously.",
  "Second player chases first innings score + 1.",
  "Tied matches enter a three-ball Super Over.",
  "Timeouts count as incorrect.",
  "Response speed does not determine runs.",
] as const;

export const INFO_MODAL_CONTENT: Record<
  Exclude<InfoModalTopic, "how-to-play">,
  { title: string; sections: Array<{ heading: string; body: string }> }
> = {
  "fair-play": {
    title: "Fair Play",
    sections: [
      {
        heading: "Human Verification",
        body: "Ranked matchmaking uses Cloudflare Turnstile human verification before entering the queue. Practice and Play a Friend remain accessible without verification.",
      },
      {
        heading: "No Automated Assistance",
        body: "Automated scripts, bots, browser extensions, and external answer-lookup tools are prohibited in ranked matches.",
      },
      {
        heading: "Server-Authoritative Validation",
        body: "All question delivery, deadlines, answer locks, and scoring are controlled by the server. Answer keys are never sent before delivery reveal.",
      },
      {
        heading: "Fair-Play Monitoring",
        body: "Unusual activity such as repeated invalid submissions, event bursts, repeated identical pairings, or repeated forfeits may be flagged for review. No system is perfect, and players are never automatically banned solely on speed or accuracy.",
      },
    ],
  },
  privacy: {
    title: "Privacy",
    sections: [
      {
        heading: "Anonymous by Design",
        body: "FanXI requires no registration, email address, phone number, or personal profile. You play with an anonymous browser session and public fan number.",
      },
      {
        heading: "Minimal Session & Fair-Play Data",
        body: "Only session identifiers, match scorecards, and server-observed fair-play events are stored. Raw human verification tokens are never persisted.",
      },
    ],
  },
};
