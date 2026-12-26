const KOLKATA_MONTH_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
});

const KOLKATA_DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
});

function getKolkataDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  weekdayShort: string;
  dayKey: string;
  seasonKey: string;
} {
  const parts = KOLKATA_DAY_FORMATTER.formatToParts(date);
  const yearStr = parts.find((p) => p.type === "year")?.value ?? "1970";
  const monthStr = parts.find((p) => p.type === "month")?.value ?? "01";
  const dayStr = parts.find((p) => p.type === "day")?.value ?? "01";
  const weekdayShort = parts.find((p) => p.type === "weekday")?.value ?? "Mon";

  return {
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
    weekdayShort,
    dayKey: `${yearStr}-${monthStr}-${dayStr}`,
    seasonKey: `${yearStr}-${monthStr}`,
  };
}

/**
 * Returns the monthly season identifier (YYYY-MM) in Asia/Kolkata time.
 */
export function getCurrentSeasonId(date: Date = new Date()): string {
  const parts = KOLKATA_MONTH_FORMATTER.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return `${year}-${month}`;
}

/**
 * Returns the weekly identifier (Monday YYYY-MM-DD in Asia/Kolkata time),
 * covering Monday 00:00 IST through next Monday 00:00 IST.
 */
export function getCurrentWeekId(date: Date = new Date()): string {
  const { year, month, day, weekdayShort } = getKolkataDateParts(date);
  const offsetMap: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  const offset = offsetMap[weekdayShort] ?? 0;
  const mondayUtc = new Date(Date.UTC(year, month - 1, day - offset));
  const y = mondayUtc.getUTCFullYear();
  const m = String(mondayUtc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(mondayUtc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns the calendar day key (YYYY-MM-DD) in Asia/Kolkata time.
 */
export function getCurrentDayKey(date: Date = new Date()): string {
  return getKolkataDateParts(date).dayKey;
}

const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function getSeasonBounds(date: Date = new Date()): {
  periodKey: string;
  displayName: string;
  startsAtMs: number;
  endsAtMs: number;
} {
  const { year, month, seasonKey } = getKolkataDateParts(date);
  const startsAtMs = Date.UTC(year, month - 1, 1) - IST_OFFSET_MS;
  const endsAtMs = Date.UTC(year, month, 1) - IST_OFFSET_MS;
  const displayName = `${MONTH_NAMES[month - 1] ?? "Season"} ${year}`;
  return {
    periodKey: seasonKey,
    displayName,
    startsAtMs,
    endsAtMs,
  };
}

export function getSeasonBoundsForId(seasonId: string): {
  periodKey: string;
  displayName: string;
  startsAtMs: number;
  endsAtMs: number;
} | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(seasonId.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const startsAtMs = Date.UTC(year, month - 1, 1) - IST_OFFSET_MS;
  const endsAtMs = Date.UTC(year, month, 1) - IST_OFFSET_MS;
  const displayName = `${MONTH_NAMES[month - 1] ?? "Season"} ${year}`;
  return {
    periodKey: `${match[1]}-${match[2]}`,
    displayName,
    startsAtMs,
    endsAtMs,
  };
}

export function getWeekBounds(date: Date = new Date()): {
  periodKey: string;
  displayName: string;
  startsAtMs: number;
  endsAtMs: number;
} {
  const { year, month, day, weekdayShort } = getKolkataDateParts(date);
  const offsetMap: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  const offset = offsetMap[weekdayShort] ?? 0;
  const mondayUtcMidnight = Date.UTC(year, month - 1, day - offset);
  const monday = new Date(mondayUtcMidnight);
  const y = monday.getUTCFullYear();
  const m = String(monday.getUTCMonth() + 1).padStart(2, "0");
  const d = String(monday.getUTCDate()).padStart(2, "0");
  const monthShort = (MONTH_NAMES[monday.getUTCMonth()] ?? "").slice(0, 3);
  return {
    periodKey: `${y}-${m}-${d}`,
    displayName: `Week of ${monthShort} ${monday.getUTCDate()}`,
    startsAtMs: mondayUtcMidnight - IST_OFFSET_MS,
    endsAtMs: mondayUtcMidnight + 7 * 24 * 60 * 60 * 1000 - IST_OFFSET_MS,
  };
}
