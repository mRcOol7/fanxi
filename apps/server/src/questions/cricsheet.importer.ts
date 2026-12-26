import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import type { QuestionDifficulty } from "@prisma/client";
import { ensureCategoriesAndSources } from "./categories";
import {
  recordImportBatch,
  saveQuestionCandidate,
  type ImportSummary,
} from "./store";
import type { QuestionCandidate } from "./text";

interface CricsheetMatch {
  info?: {
    dates?: string[];
    season?: string | number;
    venue?: string;
    city?: string;
    teams?: string[];
    player_of_match?: string[];
    toss?: { winner?: string; decision?: string };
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

const KNOWN_INTL_TEAMS = [
  "India",
  "Australia",
  "England",
  "South Africa",
  "New Zealand",
  "Pakistan",
  "Sri Lanka",
  "West Indies",
  "Bangladesh",
  "Afghanistan",
  "Ireland",
  "Zimbabwe",
];

function pickThreeDistractors(correct: string, pool: string[]): string[] | null {
  const uniquePool = [...new Set(pool.filter((p) => p && p !== correct))];
  if (uniquePool.length < 3) return null;
  // Deterministic rotation based on correct string length/charCode for variety
  const shift = correct.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % uniquePool.length;
  const rotated = [...uniquePool.slice(shift), ...uniquePool.slice(0, shift)];
  return rotated.slice(0, 3);
}

export async function ensureCricsheetExtracted(
  dataset: "ipl" | "t20s",
): Promise<string> {
  const cacheRoot = path.resolve(process.cwd(), ".cache", "cricsheet");
  const targetDir = path.join(cacheRoot, dataset);
  if (
    fs.existsSync(targetDir) &&
    fs.readdirSync(targetDir).some((f) => f.endsWith(".json"))
  ) {
    return targetDir;
  }

  fs.mkdirSync(targetDir, { recursive: true });
  const zipUrl =
    dataset === "ipl"
      ? "https://cricsheet.org/downloads/ipl_json.zip"
      : "https://cricsheet.org/downloads/t20s_json.zip";
  const zipPath = path.join(cacheRoot, `${dataset}_json.zip`);

  const response = await fetch(zipUrl, {
    headers: { "User-Agent": "FanXI-QuestionImporter/0.1" },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} downloading ${zipUrl}`);
  }
  const buf = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(zipPath, buf);

  execSync(
    `powershell -NoProfile -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${targetDir}' -Force"`,
    { stdio: "ignore" },
  );

  return targetDir;
}

export async function importCricsheetDirectory(
  directoryPath: string,
  maxMatches = 50,
  options?: {
    category?: "IPL" | "Cricket";
    sourceUrl?: string;
    targetByDifficulty?: { easy: number; medium: number; hard: number };
  },
): Promise<ImportSummary> {
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();
  const sourceId = sourcesByKey.get("cricsheet")!;
  const category = options?.category ?? "IPL";
  const sourceUrl =
    options?.sourceUrl ??
    (category === "IPL"
      ? "https://cricsheet.org/downloads/ipl_json.zip"
      : "https://cricsheet.org/downloads/t20s_json.zip");
  const batchKey = `cricsheet:${category}:${path.basename(directoryPath)}:${maxMatches}`;

  if (!fs.existsSync(directoryPath)) {
    const summary: ImportSummary = {
      batchKey,
      imported: 0,
      duplicate: 0,
      rejected: 0,
      status: "failed",
      errorMessage: `Cricsheet directory not found: ${directoryPath}.`,
    };
    await recordImportBatch(sourceId, summary);
    return summary;
  }

  const files = fs
    .readdirSync(directoryPath)
    .filter((f) => f.endsWith(".json"))
    .slice(0, maxMatches);

  // First pass: collect real venues & players from matches for authentic distractors
  const parsedMatches: CricsheetMatch[] = [];
  const venuePool: string[] = [];
  const playerPool: string[] = [];

  for (const file of files) {
    try {
      const m = JSON.parse(
        fs.readFileSync(path.join(directoryPath, file), "utf8"),
      ) as CricsheetMatch;
      parsedMatches.push(m);
      if (m.info?.venue && m.info?.city) {
        venuePool.push(`${m.info.venue}, ${m.info.city}`);
      }
      if (m.info?.player_of_match?.[0]) {
        playerPool.push(m.info.player_of_match[0]);
      }
    } catch {
      // skip malformed
    }
  }

  const teamPool = category === "IPL" ? KNOWN_IPL_TEAMS : KNOWN_INTL_TEAMS;
  const targets = options?.targetByDifficulty ?? {
    easy: 300,
    medium: 400,
    hard: 300,
  };
  const addedByDiff: Record<QuestionDifficulty, number> = {
    easy: 0,
    medium: 0,
    hard: 0,
  };

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;

  for (const match of parsedMatches) {
    if (
      addedByDiff.easy >= targets.easy &&
      addedByDiff.medium >= targets.medium &&
      addedByDiff.hard >= targets.hard
    ) {
      break;
    }

    const info = match.info;
    if (!info || !info.dates?.length || !info.teams || info.teams.length !== 2) {
      rejected += 1;
      continue;
    }

    const date = info.dates[0]!;
    const season = String(info.season ?? date.slice(0, 4));
    const [teamA, teamB] = info.teams;
    if (category === "Cricket") {
      // Only include matches between major international sides so questions stay recognizable
      if (!KNOWN_INTL_TEAMS.includes(teamA!) || !KNOWN_INTL_TEAMS.includes(teamB!)) {
        continue;
      }
    }
    const compLabel = category === "IPL" ? "IPL" : "T20 International";
    const candidates: QuestionCandidate[] = [];

    // Easy: match winner
    if (addedByDiff.easy < targets.easy && info.outcome?.winner) {
      const distractors = pickThreeDistractors(info.outcome.winner, teamPool);
      if (distractors) {
        candidates.push({
          text: `Which team won the ${season} ${compLabel} match between ${teamA} and ${teamB} on ${date}?`,
          category,
          difficulty: "easy",
          options: [info.outcome.winner, ...distractors],
          correctAnswer: info.outcome.winner,
          explanation: `${info.outcome.winner} won this ${compLabel} ${season} fixture (${date}).`,
          sourceKey: "cricsheet",
          sourceUrl,
          license: "ODC-By 1.0",
          reviewStatus: "pending_review",
        });
      }
    }

    // Medium: Player of the Match
    if (addedByDiff.medium < targets.medium && info.player_of_match?.[0]) {
      const pom = info.player_of_match[0];
      const distractors = pickThreeDistractors(pom, playerPool);
      if (distractors) {
        candidates.push({
          text: `Who was named Player of the Match in the ${season} ${compLabel} clash between ${teamA} and ${teamB} (${date})?`,
          category,
          difficulty: "medium",
          options: [pom, ...distractors],
          correctAnswer: pom,
          explanation: `${pom} won Player of the Match on ${date}.`,
          sourceKey: "cricsheet",
          sourceUrl,
          license: "ODC-By 1.0",
          reviewStatus: "pending_review",
        });
      }
    }

    // Hard: Venue
    if (addedByDiff.hard < targets.hard && info.venue && info.city) {
      const venueLabel = `${info.venue}, ${info.city}`;
      const distractors = pickThreeDistractors(venueLabel, venuePool);
      if (distractors) {
        candidates.push({
          text: `Which venue hosted the ${season} ${compLabel} match between ${teamA} and ${teamB} on ${date}?`,
          category,
          difficulty: "hard",
          options: [venueLabel, ...distractors],
          correctAnswer: venueLabel,
          explanation: `The match on ${date} was hosted at ${venueLabel}.`,
          sourceKey: "cricsheet",
          sourceUrl,
          license: "ODC-By 1.0",
          reviewStatus: "pending_review",
        });
      }
    }

    for (const candidate of candidates) {
      const res = await saveQuestionCandidate(
        candidate,
        categoriesByName,
        sourcesByKey,
      );
      if (res.outcome === "imported") {
        imported += 1;
        addedByDiff[candidate.difficulty] += 1;
      } else if (res.outcome === "duplicate") {
        duplicate += 1;
      } else {
        rejected += 1;
      }
    }
  }

  const summary: ImportSummary = {
    batchKey,
    imported,
    duplicate,
    rejected,
    status: "completed",
  };
  await recordImportBatch(sourceId, summary, {
    directoryPath,
    category,
    maxMatches,
    filesScanned: files.length,
    addedByDiff,
  });
  return summary;
}
