import fs from "fs";
import path from "path";
import { ensureCategoriesAndSources } from "./categories";
import { recordImportBatch, saveQuestionCandidate, type ImportSummary } from "./store";
import type { QuestionCandidate } from "./text";

interface CricsheetMatch {
  info?: {
    dates?: string[];
    season?: string | number;
    venue?: string;
    city?: string;
    teams?: string[];
    player_of_match?: string[];
    outcome?: {
      winner?: string;
      by?: { runs?: number; wickets?: number };
    };
  };
}

const KNOWN_IPL_TEAMS = [
  "Chennai Super Kings",
  "Mumbai Indians",
  "Royal Challengers Bengaluru",
  "Kolkata Knight Riders",
  "Gujarat Titans",
  "Rajasthan Royals",
  "Sunrisers Hyderabad",
  "Delhi Capitals",
  "Punjab Kings",
  "Lucknow Super Giants",
];

function pickThreeDistractors(correct: string, pool: string[]): string[] | null {
  const uniquePool = [...new Set(pool.filter((p) => p && p !== correct))];
  if (uniquePool.length < 3) return null;
  return uniquePool.slice(0, 3);
}

/**
 * Generates reviewable (pending_review) IPL questions from a local directory
 * of Cricsheet IPL JSON match files (downloaded from https://cricsheet.org/downloads/ipl_json.zip).
 * Never auto-publishes generated facts without review.
 */
export async function importCricsheetDirectory(
  directoryPath: string,
  maxMatches = 50,
): Promise<ImportSummary> {
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();
  const sourceId = sourcesByKey.get("cricsheet")!;
  const batchKey = `cricsheet:${path.basename(directoryPath)}:${maxMatches}`;

  if (!fs.existsSync(directoryPath)) {
    const summary: ImportSummary = {
      batchKey,
      imported: 0,
      duplicate: 0,
      rejected: 0,
      status: "failed",
      errorMessage: `Cricsheet directory not found: ${directoryPath}. Download https://cricsheet.org/downloads/ipl_json.zip and extract it locally.`,
    };
    await recordImportBatch(sourceId, summary);
    return summary;
  }

  const files = fs
    .readdirSync(directoryPath)
    .filter((f) => f.endsWith(".json"))
    .slice(0, maxMatches);

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;

  for (const file of files) {
    const fullPath = path.join(directoryPath, file);
    let match: CricsheetMatch;
    try {
      match = JSON.parse(fs.readFileSync(fullPath, "utf8")) as CricsheetMatch;
    } catch {
      rejected += 1;
      continue;
    }

    const info = match.info;
    if (!info || !info.dates?.length || !info.teams || info.teams.length !== 2) {
      rejected += 1;
      continue;
    }

    const date = info.dates[0]!;
    const season = String(info.season ?? date.slice(0, 4));
    const [teamA, teamB] = info.teams;
    const candidates: QuestionCandidate[] = [];

    if (info.outcome?.winner) {
      const distractors = pickThreeDistractors(info.outcome.winner, KNOWN_IPL_TEAMS);
      if (distractors) {
        candidates.push({
          text: `Which team won the ${season} IPL match between ${teamA} and ${teamB} played on ${date}?`,
          category: "IPL",
          difficulty: "hard",
          options: [info.outcome.winner, ...distractors],
          correctAnswer: info.outcome.winner,
          explanation: `${info.outcome.winner} won this IPL ${season} fixture (${date}).`,
          sourceKey: "cricsheet",
          sourceUrl: "https://cricsheet.org/downloads/ipl_json.zip",
          license: "ODC-By 1.0",
          reviewStatus: "pending_review",
        });
      }
    }

    if (info.venue && info.city) {
      const venueLabel = `${info.venue}, ${info.city}`;
      const distractors = pickThreeDistractors(venueLabel, [
        "Wankhede Stadium, Mumbai",
        "M. A. Chidambaram Stadium, Chennai",
        "Eden Gardens, Kolkata",
        "Narendra Modi Stadium, Ahmedabad",
        "M. Chinnaswamy Stadium, Bengaluru",
      ]);
      if (distractors) {
        candidates.push({
          text: `Which venue hosted the ${season} IPL match between ${teamA} and ${teamB} on ${date}?`,
          category: "IPL",
          difficulty: "hard",
          options: [venueLabel, ...distractors],
          correctAnswer: venueLabel,
          explanation: `The match on ${date} was hosted at ${venueLabel}.`,
          sourceKey: "cricsheet",
          sourceUrl: "https://cricsheet.org/downloads/ipl_json.zip",
          license: "ODC-By 1.0",
          reviewStatus: "pending_review",
        });
      }
    }

    for (const candidate of candidates) {
      const res = await saveQuestionCandidate(candidate, categoriesByName, sourcesByKey);
      if (res.outcome === "imported") imported += 1;
      else if (res.outcome === "duplicate") duplicate += 1;
      else rejected += 1;
    }
  }

  const summary: ImportSummary = {
    batchKey,
    imported,
    duplicate,
    rejected,
    status: "completed",
  };
  await recordImportBatch(sourceId, summary, { directoryPath, maxMatches, filesScanned: files.length });
  return summary;
}
