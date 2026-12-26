import { prisma } from "../config/database";
import { QUESTION_SOURCES } from "./categories";
import { validateQuestionCandidate, type QuestionCandidate } from "./text";

const CANONICAL_KEYS = ["A", "B", "C", "D"] as const;

export type SaveOutcome = "imported" | "duplicate" | "rejected";

export async function saveQuestionCandidate(
  candidate: QuestionCandidate,
  categoriesByName: Map<string, string>,
  sourcesByKey: Map<string, string>,
): Promise<{ outcome: SaveOutcome; reason?: string; questionId?: string }> {
  const categoryId = categoriesByName.get(candidate.category);
  if (!categoryId) {
    return { outcome: "rejected", reason: `Unknown category: ${candidate.category}` };
  }

  const sourceId = sourcesByKey.get(candidate.sourceKey);
  if (!sourceId) {
    return { outcome: "rejected", reason: `Unknown source: ${candidate.sourceKey}` };
  }

  const validation = validateQuestionCandidate(candidate);
  if (!validation.valid || !validation.normalized) {
    return { outcome: "rejected", reason: validation.reason };
  }

  const { text, options, correctIndex, textHash, duplicateHash } = validation.normalized;

  const existing = await prisma.question.findFirst({
    where: {
      OR: [{ duplicateHash }, { textHash }],
    },
    select: { id: true },
  });

  if (existing) {
    return { outcome: "duplicate", reason: "Duplicate question or normalized text" };
  }

  const sourceMeta = QUESTION_SOURCES[candidate.sourceKey];

  try {
    const createdQuestionId = await prisma.$transaction(async (tx) => {
      const question = await tx.question.create({
        data: {
          text,
          categoryId,
          difficulty: candidate.difficulty,
          language: candidate.language ?? "en",
          explanation: candidate.explanation?.trim() || null,
          sourceId,
          sourceName: sourceMeta?.name ?? candidate.sourceKey,
          sourceUrl: candidate.sourceUrl ?? sourceMeta?.sourceUrl ?? null,
          license: candidate.license ?? sourceMeta?.license ?? null,
          textHash,
          duplicateHash,
          reviewStatus: candidate.reviewStatus ?? "pending_review",
          isActive: true,
        },
      });

      let correctOptionId: string | null = null;
      for (let i = 0; i < options.length; i += 1) {
        const isCorrect = i === correctIndex;
        const opt = await tx.questionOption.create({
          data: {
            questionId: question.id,
            canonicalKey: CANONICAL_KEYS[i]!,
            text: options[i]!,
            isCorrect,
            sortOrder: i,
          },
        });
        if (isCorrect) {
          correctOptionId = opt.id;
        }
      }

      if (correctOptionId) {
        await tx.question.update({
          where: { id: question.id },
          data: { correctOptionId },
        });
      }

      return question.id;
    });

    return { outcome: "imported", questionId: createdQuestionId };
  } catch (error) {
    // Handle concurrent unique constraint collision gracefully as duplicate
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return { outcome: "duplicate", reason: "Unique constraint duplicate" };
    }
    throw error;
  }
}

export interface ImportSummary {
  batchKey: string;
  imported: number;
  duplicate: number;
  rejected: number;
  status: "completed" | "partial" | "failed";
  errorMessage?: string;
}

export async function recordImportBatch(
  sourceId: string,
  summary: ImportSummary,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await prisma.questionImport.upsert({
    where: { batchKey: summary.batchKey },
    update: {
      status: summary.status,
      importedCount: summary.imported,
      duplicateCount: summary.duplicate,
      rejectedCount: summary.rejected,
      errorMessage: summary.errorMessage ?? null,
      metadata: metadata ? (metadata as object) : undefined,
      completedAt: new Date(),
    },
    create: {
      sourceId,
      batchKey: summary.batchKey,
      status: summary.status,
      importedCount: summary.imported,
      duplicateCount: summary.duplicate,
      rejectedCount: summary.rejected,
      errorMessage: summary.errorMessage ?? null,
      metadata: metadata ? (metadata as object) : undefined,
      completedAt: new Date(),
    },
  });
}
