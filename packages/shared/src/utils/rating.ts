export type RatingLevel =
  | "Legend"
  | "Master"
  | "Expert"
  | "Strong"
  | "Good"
  | "Average"
  | "Learner"
  | "Beginner";

export function getRatingLevel(rating: number): RatingLevel {
  if (rating >= 1700) return "Legend";
  if (rating >= 1600) return "Master";
  if (rating >= 1500) return "Expert";
  if (rating >= 1400) return "Strong";
  if (rating >= 1300) return "Good";
  if (rating >= 1200) return "Average";
  if (rating >= 1100) return "Learner";
  return "Beginner";
}
