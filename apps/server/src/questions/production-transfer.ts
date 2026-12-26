import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import type { QuestionDifficulty, QuestionSourceType } from "@prisma/client";
import { prisma } from "../config/database";
import { ensureTeamsSeeded } from "../services/team.service";
import { ensureCategoriesAndSources, QUESTION_SOURCES } from "./categories";
import { recordImportBatch } from "./store";
import { validateQuestionCandidate, type QuestionCandidate } from "./text";

export const DEFAULT_PRODUCTION_EXPORT_PATH = path.resolve(
  __dirname,
  "data",
  "production-questions.json",
);

export interface ExportedTranslation {
  language: string;
  text: string;
  optionTranslations: unknown;
  explanation: string | null;
}

export interface ExportedProductionQuestion {
  text: string;
  category: string;
  difficulty: QuestionDifficulty;
  language: string;
  explanation: string | null;
  sourceKey: QuestionCandidate["sourceKey"];
  sourceName: string;
  sourceType: QuestionSourceType;
  sourceUrl: string | null;
  license: string | null;
  options: string[];
  correctAnswer: string;
  translations: ExportedTranslation[];
}

export interface ProductionQuestionsExportFile {
  version: 1;
  exportedAt: string;
  count: number;
  questions: ExportedProductionQuestion[];
}

function mapSourceTypeToKey(
  type: QuestionSourceType,
  name: string,
): QuestionCandidate["sourceKey"] {
  if (type === "opentdb") return "opentdb";
  if (type === "cricsheet") return "cricsheet";
  if (type === "generated") return name.toLowerCase().includes("math") ? "math" : "original";
  return "original";
}

export async function exportProductionQuestions(
  outputPath: string = DEFAULT_PRODUCTION_EXPORT_PATH,
): Promise<{ outputPath: string; count: number; bytes: number }> {
  const rows = await prisma.question.findMany({
    where: {
      isActive: true,
      reviewStatus: "approved",
    },
    orderBy: [{ category: { sortOrder: "asc" } }, { createdAt: "asc" }],
    include: {
      category: { select: { name: true } },
      source: { select: { name: true, type: true } },
      options: { orderBy: { sortOrder: "asc" } },
      translations: {
        where: { reviewStatus: "approved" },
        select: {
          language: true,
          text: true,
          optionTranslations: true,
          explanation: true,
        },
      },
    },
  });

  const questions: ExportedProductionQuestion[] = [];
  for (const q of rows) {
    const correctOpt = q.options.find((o) => o.isCorrect);
    if (q.options.length !== 4 || !correctOpt) continue;

    questions.push({
      text: q.text,
      category: q.category.name,
      difficulty: q.difficulty,
      language: q.language,
      explanation: q.explanation,
      sourceKey: mapSourceTypeToKey(q.source.type, q.source.name),
      sourceName: q.source.name,
      sourceType: q.source.type,
      sourceUrl: q.sourceUrl,
      license: q.license,
      options: q.options.map((o) => o.text),
      correctAnswer: correctOpt.text,
      translations: q.translations,
    });
  }

  const payload: ProductionQuestionsExportFile = {
    version: 1,
    exportedAt: new Date().toISOString(),
    count: questions.length,
    questions,
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const json = JSON.stringify(payload);
  fs.writeFileSync(outputPath, json, "utf8");

  return {
    outputPath,
    count: questions.length,
    bytes: Buffer.byteLength(json, "utf8"),
  };
}

export async function importProductionQuestions(
  inputPath: string = DEFAULT_PRODUCTION_EXPORT_PATH,
): Promise<{
  inputPath: string;
  totalInFile: number;
  imported: number;
  duplicate: number;
  rejected: number;
}> {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Production question export not found: ${inputPath}`);
  }

  await ensureTeamsSeeded();
  const { categoriesByName, sourcesByKey } = await ensureCategoriesAndSources();

  const parsed = JSON.parse(
    fs.readFileSync(inputPath, "utf8"),
  ) as ProductionQuestionsExportFile;

  const existing = await prisma.question.findMany({
    select: { duplicateHash: true, textHash: true },
  });
  const existingDupHashes = new Set(existing.map((q) => q.duplicateHash));
  const existingTextHashes = new Set(existing.map((q) => q.textHash));

  const CANONICAL_KEYS = ["A", "B", "C", "D"] as const;
  const BATCH_SIZE = 150;

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;

  interface PreparedQuestion {
    questionData: {
      id: string;
      text: string;
      categoryId: string;
      difficulty: QuestionDifficulty;
      language: string;
      correctOptionId: string;
      explanation: string | null;
      sourceId: string;
      sourceName: string;
      sourceUrl: string | null;
      license: string | null;
      textHash: string;
      duplicateHash: string;
      reviewStatus: "approved";
      isActive: true;
    };
    optionRows: Array<{
      id: string;
      questionId: string;
      canonicalKey: string;
      text: string;
      isCorrect: boolean;
      sortOrder: number;
    }>;
    translationRows: Array<{
      questionId: string;
      language: string;
      text: string;
      optionTranslations: object;
      explanation: string | null;
      reviewStatus: "approved";
    }>;
  }

  const prepared: PreparedQuestion[] = [];

  for (const item of parsed.questions ?? []) {
    const categoryId = categoriesByName.get(item.category);
    const sourceId = sourcesByKey.get(item.sourceKey);
    if (!categoryId || !sourceId) {
      rejected += 1;
      continue;
    }

    const validation = validateQuestionCandidate({
      text: item.text,
      category: item.category,
      difficulty: item.difficulty,
      language: item.language,
      options: item.options,
      correctAnswer: item.correctAnswer,
      explanation: item.explanation,
      sourceKey: item.sourceKey,
      sourceUrl: item.sourceUrl ?? undefined,
      license: item.license ?? undefined,
      reviewStatus: "approved",
    });

    if (!validation.valid || !validation.normalized) {
      rejected += 1;
      continue;
    }

    const { text, options, correctIndex, textHash, duplicateHash } =
      validation.normalized;

    if (
      existingDupHashes.has(duplicateHash) ||
      existingTextHashes.has(textHash)
    ) {
      duplicate += 1;
      continue;
    }

    existingDupHashes.add(duplicateHash);
    existingTextHashes.add(textHash);

    const questionId = randomUUID();
    const sourceMeta = QUESTION_SOURCES[item.sourceKey];
    let correctOptionId = "";

    const optionRows = options.map((optText, idx) => {
      const optId = randomUUID();
      const isCorrect = idx === correctIndex;
      if (isCorrect) correctOptionId = optId;
      return {
        id: optId,
        questionId,
        canonicalKey: CANONICAL_KEYS[idx]!,
        text: optText,
        isCorrect,
        sortOrder: idx,
      };
    });

    const translationRows = (item.translations ?? []).map((tr) => ({
      questionId,
      language: tr.language,
      text: tr.text,
      optionTranslations: tr.optionTranslations as object,
      explanation: tr.explanation,
      reviewStatus: "approved" as const,
    }));

    prepared.push({
      questionData: {
        id: questionId,
        text,
        categoryId,
        difficulty: item.difficulty,
        language: item.language ?? "en",
        correctOptionId,
        explanation: item.explanation?.trim() || null,
        sourceId,
        sourceName: sourceMeta?.name ?? item.sourceKey,
        sourceUrl: item.sourceUrl ?? sourceMeta?.sourceUrl ?? null,
        license: item.license ?? sourceMeta?.license ?? null,
        textHash,
        duplicateHash,
        reviewStatus: "approved",
        isActive: true,
      },
      optionRows,
      translationRows,
    });
  }

  for (let i = 0; i < prepared.length; i += BATCH_SIZE) {
    const chunk = prepared.slice(i, i + BATCH_SIZE);
    const questionRows = chunk.map((c) => c.questionData);
    const optionRows = chunk.flatMap((c) => c.optionRows);
    const translationRows = chunk.flatMap((c) => c.translationRows);

    await prisma.$transaction(
      async (tx) => {
        await tx.question.createMany({ data: questionRows });
        await tx.questionOption.createMany({ data: optionRows });
        if (translationRows.length > 0) {
          await tx.questionTranslation.createMany({
            data: translationRows,
            skipDuplicates: true,
          });
        }
      },
      { timeout: 30000 },
    );

    imported += chunk.length;
  }

  await recordImportBatch(sourcesByKey.get("original")!, {
    batchKey: `production-import:${new Date().toISOString().slice(0, 10)}`,
    imported,
    duplicate,
    rejected,
    status: "completed",
  });

  return {
    inputPath,
    totalInFile: parsed.questions?.length ?? 0,
    imported,
    duplicate,
    rejected,
  };
}
