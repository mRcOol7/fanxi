import fs from "fs";
import path from "path";
import type { QuestionDifficulty, QuestionReviewStatus } from "@prisma/client";
import { ensureCategoriesAndSources } from "./categories";
import { recordImportBatch, saveQuestionCandidate, type ImportSummary } from "./store";
import type { QuestionCandidate } from "./text";

export interface RawJsonQuestion {
  text: string;
  category: string;
  difficulty: QuestionDifficulty;
  language?: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
  sourceUrl?: string;
  license?: string;
  reviewStatus?: QuestionReviewStatus;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export async function importQuestionsFromFile(
  filePath: string,
  sourceKey: "original" | "math" | "opentdb" | "cricsheet" = "original",
): Promise<ImportSummary> {
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();
  const sourceId = sourcesByKey.get(sourceKey)!;
  const resolved = path.resolve(filePath);
  const batchKey = `file:${path.basename(resolved)}:${sourceKey}`;

  if (!fs.existsSync(resolved)) {
    throw new Error(`Question file not found: ${resolved}`);
  }

  const raw = fs.readFileSync(resolved, "utf8");
  let items: QuestionCandidate[] = [];

  if (resolved.endsWith(".json")) {
    const parsed = JSON.parse(raw) as RawJsonQuestion[];
    items = parsed.map((q) => ({
      text: q.text,
      category: q.category,
      difficulty: q.difficulty,
      language: q.language ?? "en",
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation ?? null,
      sourceKey,
      sourceUrl: q.sourceUrl ?? null,
      license: q.license ?? null,
      reviewStatus: q.reviewStatus ?? "approved",
    }));
  } else if (resolved.endsWith(".csv")) {
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const header = parseCsvLine(lines[0] ?? "").map((h) => h.toLowerCase());
    for (let i = 1; i < lines.length; i += 1) {
      const cols = parseCsvLine(lines[i]!);
      const get = (name: string) => cols[header.indexOf(name)] ?? "";
      const diffRaw = get("difficulty").toLowerCase();
      const difficulty: QuestionDifficulty =
        diffRaw === "easy" || diffRaw === "hard" ? diffRaw : "medium";
      const statusRaw = get("reviewstatus").toLowerCase();
      const reviewStatus: QuestionReviewStatus =
        statusRaw === "approved" || statusRaw === "rejected" ? statusRaw : "pending_review";

      items.push({
        text: get("text"),
        category: get("category"),
        difficulty,
        language: get("language") || "en",
        options: [get("optiona"), get("optionb"), get("optionc"), get("optiond")],
        correctAnswer: get("correctanswer"),
        explanation: get("explanation") || null,
        sourceKey,
        reviewStatus,
      });
    }
  } else {
    throw new Error("Unsupported file format. Use .json or .csv");
  }

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;

  for (const item of items) {
    const outcome = await saveQuestionCandidate(item, categoriesByName, sourcesByKey);
    if (outcome.outcome === "imported") imported += 1;
    else if (outcome.outcome === "duplicate") duplicate += 1;
    else rejected += 1;
  }

  const summary: ImportSummary = {
    batchKey,
    imported,
    duplicate,
    rejected,
    status: "completed",
  };
  await recordImportBatch(sourceId, summary, { filePath: resolved, totalItems: items.length });
  return summary;
}
