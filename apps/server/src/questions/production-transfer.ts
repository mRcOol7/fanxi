import fs from "fs";
import path from "path";
import type { QuestionDifficulty, QuestionSourceType } from "@prisma/client";
import { prisma } from "../config/database";
import { ensureTeamsSeeded } from "../services/team.service";
import { ensureCategoriesAndSources } from "./categories";
import { recordImportBatch, saveQuestionCandidate } from "./store";
import type { QuestionCandidate } from "./text";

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

  let imported = 0;
  let duplicate = 0;
  let rejected = 0;

  for (const item of parsed.questions ?? []) {
    const res = await saveQuestionCandidate(
      {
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
      },
      categoriesByName,
      sourcesByKey,
    );

    if (res.outcome === "imported") {
      imported += 1;
      if (res.questionId && item.translations?.length) {
        for (const tr of item.translations) {
          await prisma.questionTranslation.upsert({
            where: {
              questionId_language: {
                questionId: res.questionId,
                language: tr.language,
              },
            },
            create: {
              questionId: res.questionId,
              language: tr.language,
              text: tr.text,
              optionTranslations: tr.optionTranslations as object,
              explanation: tr.explanation,
              reviewStatus: "approved",
            },
            update: {},
          });
        }
      }
    } else if (res.outcome === "duplicate") {
      duplicate += 1;
    } else {
      rejected += 1;
    }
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
