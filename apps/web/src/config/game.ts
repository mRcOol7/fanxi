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
        heading: "Server-Authoritative Scoring",
        body: "All question timing, answer validation, and run/wicket calculations are verified on the server.",
      },
      {
        heading: "Anti-Cheat & Integrity",
        body: "Automated scripts, tab-switching exploits, and artificial rating manipulation are filtered from ranked standings.",
      },
    ],
  },
  privacy: {
    title: "Privacy",
    sections: [
      {
        heading: "Anonymous by Design",
        body: "FanXI requires no registration, email address, phone number, or personal profile.",
      },
      {
        heading: "Minimal Session Data",
        body: "Only ephemeral match session identifiers and aggregate team-level statistics are used to run matches and rankings.",
      },
    ],
  },
};
