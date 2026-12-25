const KOLKATA_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
});

/**
 * Returns the monthly season identifier (YYYY-MM) in Asia/Kolkata time.
 */
export function getCurrentSeasonId(date: Date = new Date()): string {
  const parts = KOLKATA_FORMATTER.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return `${year}-${month}`;
}
