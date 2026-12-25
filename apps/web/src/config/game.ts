export const QUIZ_CATEGORIES = [
  "Mixed",
  "General Knowledge",
  "Indian GK",
  "Mathematics",
  "Science",
  "Geography",
  "History",
  "Technology",
  "Reasoning",
  "Entertainment",
  "Sports",
  "Cricket",
  "IPL",
] as const;

export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];

export const DIFFICULTY_LEVELS = ["Standard", "Advanced"] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const RANKING_PERIODS = ["Season", "This Week", "All Time"] as const;
export type RankingPeriod = (typeof RANKING_PERIODS)[number];

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export type InfoModalTopic = "how-to-play" | "fair-play" | "privacy";

export const INFO_MODAL_CONTENT: Record<
  InfoModalTopic,
  { title: string; sections: Array<{ heading: string; body: string }> }
> = {
  "how-to-play": {
    title: "How to Play Brain Cricket",
    sections: [
      {
        heading: "1. Pick Your Franchise",
        body: "Select the IPL team you represent. There are no accounts, nicknames, or logins — your team is your identity.",
      },
      {
        heading: "2. Six Balls, Two Wickets",
        body: "Each innings lasts one over (6 deliveries) with 2 wickets in hand. Both players answer the exact same questions.",
      },
      {
        heading: "3. Bat, Bowl & Chase",
        body: "One player bats while the other bowls. Accurate, timely answers score runs (1s, 2s, 4s, 6s); misses or wrong answers risk a wicket. The second player chases the target.",
      },
      {
        heading: "4. Global Team Rankings",
        body: "Ranked matches contribute directly to your chosen franchise's standing on the global FanXI scorecard.",
      },
    ],
  },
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
