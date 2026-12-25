import type { QuestionSourceType } from "@prisma/client";
import { prisma } from "../config/database";

export interface CategorySeed {
  slug: string;
  name: string;
  sortOrder: number;
}

/**
 * Stored question categories matching frontend configuration.
 * "Mixed" is a selection mode, never a stored category.
 */
export const QUESTION_CATEGORIES: readonly CategorySeed[] = [
  { slug: "general-knowledge", name: "General Knowledge", sortOrder: 1 },
  { slug: "indian-gk", name: "Indian GK", sortOrder: 2 },
  { slug: "mathematics", name: "Mathematics", sortOrder: 3 },
  { slug: "science", name: "Science", sortOrder: 4 },
  { slug: "geography", name: "Geography", sortOrder: 5 },
  { slug: "history", name: "History", sortOrder: 6 },
  { slug: "technology", name: "Technology", sortOrder: 7 },
  { slug: "reasoning", name: "Reasoning", sortOrder: 8 },
  { slug: "entertainment", name: "Entertainment", sortOrder: 9 },
  { slug: "sports", name: "Sports", sortOrder: 10 },
  { slug: "cricket", name: "Cricket", sortOrder: 11 },
  { slug: "ipl", name: "IPL", sortOrder: 12 },
] as const;

export const CRICKET_CATEGORY_NAMES = new Set(["Cricket", "IPL"]);

export const GENERAL_CATEGORY_NAMES = QUESTION_CATEGORIES.map((c) => c.name).filter(
  (name) => !CRICKET_CATEGORY_NAMES.has(name),
);

export interface SourceSeed {
  name: string;
  type: QuestionSourceType;
  sourceUrl: string | null;
  license: string | null;
  attribution: string | null;
}

export const QUESTION_SOURCES: Record<string, SourceSeed> = {
  original: {
    name: "FanXI Original",
    type: "original",
    sourceUrl: null,
    license: "FanXI Proprietary",
    attribution: "Curated original questions for FanXI Brain Cricket.",
  },
  math: {
    name: "FanXI Math Generator",
    type: "generated",
    sourceUrl: null,
    license: "FanXI Generated",
    attribution: "Deterministically generated arithmetic and reasoning questions.",
  },
  opentdb: {
    name: "Open Trivia DB",
    type: "opentdb",
    sourceUrl: "https://opentdb.com/",
    license: "CC BY-SA 4.0",
    attribution: "Questions sourced from Open Trivia DB (https://opentdb.com/), licensed under CC BY-SA 4.0.",
  },
  cricsheet: {
    name: "Cricsheet IPL",
    type: "cricsheet",
    sourceUrl: "https://cricsheet.org/downloads/ipl_json.zip",
    license: "ODC-By 1.0",
    attribution: "Historical IPL match data from Cricsheet (https://cricsheet.org/).",
  },
};

export async function ensureCategoriesAndSources(): Promise<{
  categoriesByName: Map<string, string>;
  sourcesByKey: Map<string, string>;
}> {
  const categoriesByName = new Map<string, string>();
  for (const cat of QUESTION_CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: cat.sortOrder, isActive: true },
      create: { slug: cat.slug, name: cat.name, sortOrder: cat.sortOrder, isActive: true },
    });
    categoriesByName.set(record.name, record.id);
  }

  const sourcesByKey = new Map<string, string>();
  for (const [key, src] of Object.entries(QUESTION_SOURCES)) {
    const record = await prisma.questionSource.upsert({
      where: { name: src.name },
      update: {
        type: src.type,
        sourceUrl: src.sourceUrl,
        license: src.license,
        attribution: src.attribution,
      },
      create: {
        name: src.name,
        type: src.type,
        sourceUrl: src.sourceUrl,
        license: src.license,
        attribution: src.attribution,
      },
    });
    sourcesByKey.set(key, record.id);
  }

  return { categoriesByName, sourcesByKey };
}
