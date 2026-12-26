import type { QuestionDifficulty } from "@prisma/client";
import { prisma } from "../config/database";
import { ensureCategoriesAndSources } from "./categories";
import {
  ensureCricsheetExtracted,
  importCricsheetDirectory,
} from "./cricsheet.importer";
import { generateMathDistribution } from "./math.generator";
import { importOpenTdbBulkTarget } from "./opentdb.importer";
import { generateReasoningDistribution } from "./reasoning.generator";
import { getQuestionBankStats } from "./stats";
import { recordImportBatch, saveQuestionCandidate } from "./store";
import { importIndianGkFromWikidata } from "./wikidata.importer";

const TARGETS: Record<string, { easy: number; medium: number; hard: number }> = {
  "General Knowledge": { easy: 150, medium: 200, hard: 150 },
  "Indian GK": { easy: 150, medium: 200, hard: 150 },
  Mathematics: { easy: 150, medium: 200, hard: 150 },
  Science: { easy: 150, medium: 200, hard: 150 },
  Geography: { easy: 150, medium: 200, hard: 150 },
  History: { easy: 150, medium: 200, hard: 150 },
  Technology: { easy: 150, medium: 200, hard: 150 },
  Reasoning: { easy: 150, medium: 200, hard: 150 },
  Entertainment: { easy: 150, medium: 200, hard: 150 },
  Sports: { easy: 150, medium: 200, hard: 150 },
  Cricket: { easy: 300, medium: 400, hard: 300 },
  IPL: { easy: 300, medium: 400, hard: 300 },
};

async function getCurrentCountsByCategory(): Promise<
  Record<string, { easy: number; medium: number; hard: number }>
> {
  const rows = await prisma.question.findMany({
    where: { isActive: true },
    select: {
      difficulty: true,
      category: { select: { name: true } },
    },
  });

  const map: Record<string, { easy: number; medium: number; hard: number }> = {};
  for (const r of rows) {
    const cur = map[r.category.name] ?? { easy: 0, medium: 0, hard: 0 };
    cur[r.difficulty] += 1;
    map[r.category.name] = cur;
  }
  return map;
}

export async function runBulkExpansion(onlyStages?: Set<string>) {
  const shouldRun = (stage: string) =>
    !onlyStages || onlyStages.size === 0 || onlyStages.has(stage);

  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();
  const counts = await getCurrentCountsByCategory();

  const deficit = (cat: string, diff: QuestionDifficulty): number => {
    const target = TARGETS[cat]?.[diff] ?? 0;
    const have = counts[cat]?.[diff] ?? 0;
    return Math.max(0, target - have);
  };

  // 1. Deterministic Mathematics & Reasoning (approved)
  if (shouldRun("math")) {
    const need = {
      easy: deficit("Mathematics", "easy"),
      medium: deficit("Mathematics", "medium"),
      hard: deficit("Mathematics", "hard"),
    };
    if (need.easy + need.medium + need.hard > 0) {
      const candidates = generateMathDistribution(need, 20261226);
      let imported = 0;
      let duplicate = 0;
      let rejected = 0;
      for (const c of candidates) {
        const res = await saveQuestionCandidate(c, categoriesByName, sourcesByKey);
        if (res.outcome === "imported") imported += 1;
        else if (res.outcome === "duplicate") duplicate += 1;
        else rejected += 1;
      }
      await recordImportBatch(sourcesByKey.get("math")!, {
        batchKey: `expand:math:${new Date().toISOString().slice(0, 10)}`,
        imported,
        duplicate,
        rejected,
        status: "completed",
      });
      console.log("Mathematics:", { imported, duplicate, rejected });
    }
  }

  if (shouldRun("reasoning")) {
    const need = {
      easy: deficit("Reasoning", "easy"),
      medium: deficit("Reasoning", "medium"),
      hard: deficit("Reasoning", "hard"),
    };
    if (need.easy + need.medium + need.hard > 0) {
      const candidates = generateReasoningDistribution(need, 505261);
      let imported = 0;
      let duplicate = 0;
      let rejected = 0;
      for (const c of candidates) {
        const res = await saveQuestionCandidate(c, categoriesByName, sourcesByKey);
        if (res.outcome === "imported") imported += 1;
        else if (res.outcome === "duplicate") duplicate += 1;
        else rejected += 1;
      }
      await recordImportBatch(sourcesByKey.get("original")!, {
        batchKey: `expand:reasoning:${new Date().toISOString().slice(0, 10)}`,
        imported,
        duplicate,
        rejected,
        status: "completed",
      });
      console.log("Reasoning:", { imported, duplicate, rejected });
    }
  }

  // 2. Cricsheet IPL & Cricket (pending_review)
  if (shouldRun("cricsheet")) {
    try {
      const iplNeed = {
        easy: deficit("IPL", "easy"),
        medium: deficit("IPL", "medium"),
        hard: deficit("IPL", "hard"),
      };
      if (iplNeed.easy + iplNeed.medium + iplNeed.hard > 0) {
        const iplDir = await ensureCricsheetExtracted("ipl");
        const iplSummary = await importCricsheetDirectory(iplDir, 2000, {
          category: "IPL",
          targetByDifficulty: iplNeed,
        });
        console.log("Cricsheet IPL:", iplSummary);
      }
    } catch (err) {
      console.warn(
        "Cricsheet IPL skipped/failed:",
        err instanceof Error ? err.message : String(err),
      );
    }

    try {
      const cktNeed = {
        easy: deficit("Cricket", "easy"),
        medium: deficit("Cricket", "medium"),
        hard: deficit("Cricket", "hard"),
      };
      if (cktNeed.easy + cktNeed.medium + cktNeed.hard > 0) {
        const t20Dir = await ensureCricsheetExtracted("t20s");
        const cktSummary = await importCricsheetDirectory(t20Dir, 3000, {
          category: "Cricket",
          targetByDifficulty: cktNeed,
        });
        console.log("Cricsheet Cricket:", cktSummary);
      }
    } catch (err) {
      console.warn(
        "Cricsheet Cricket skipped/failed:",
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // 3. Wikidata Indian GK (pending_review)
  if (shouldRun("wikidata")) {
    try {
      const wdSummary = await importIndianGkFromWikidata();
      console.log("Wikidata Indian GK:", wdSummary);
    } catch (err) {
      console.warn(
        "Wikidata Indian GK skipped/failed:",
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // 4. Open Trivia DB categories (pending_review)
  if (shouldRun("opentdb")) {
    const otdbCategories = [
      "General Knowledge",
      "Science",
      "Technology",
      "Geography",
      "History",
      "Entertainment",
      "Sports",
    ];
    const diffs: QuestionDifficulty[] = ["easy", "medium", "hard"];
    for (const cat of otdbCategories) {
      for (const diff of diffs) {
        const need = deficit(cat, diff);
        if (need <= 0) continue;
        const summary = await importOpenTdbBulkTarget({
          categoryName: cat,
          difficulty: diff,
          needed: need,
        });
        console.log(`OpenTDB ${cat} (${diff}):`, summary);
      }
    }
  }

  const finalStats = await getQuestionBankStats();
  console.log("Final Question Bank Stats:", JSON.stringify(finalStats, null, 2));
}
