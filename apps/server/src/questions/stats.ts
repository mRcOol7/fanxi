import { prisma } from "../config/database";
import { QUESTION_CATEGORIES } from "./categories";

export interface QuestionBankStats {
  total: number;
  approved: number;
  pendingReview: number;
  rejected: number;
  duplicateRejections: number;
  byCategory: Record<
    string,
    {
      total: number;
      easy: number;
      medium: number;
      hard: number;
      approved: number;
      pending: number;
      rejected: number;
    }
  >;
  byDifficulty: { easy: number; medium: number; hard: number };
  insufficientForStandard: string[];
  insufficientForAdvanced: string[];
}

export async function getQuestionBankStats(): Promise<QuestionBankStats> {
  const [questions, imports] = await Promise.all([
    prisma.question.findMany({
      where: { isActive: true },
      select: {
        difficulty: true,
        reviewStatus: true,
        category: { select: { name: true } },
      },
    }),
    prisma.questionImport.findMany({
      select: { duplicateCount: true },
    }),
  ]);

  const byCategory: QuestionBankStats["byCategory"] = {};
  for (const cat of QUESTION_CATEGORIES) {
    byCategory[cat.name] = {
      total: 0,
      easy: 0,
      medium: 0,
      hard: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
    };
  }

  let approved = 0;
  let pendingReview = 0;
  let rejected = 0;
  const byDifficulty = { easy: 0, medium: 0, hard: 0 };

  for (const q of questions) {
    if (q.reviewStatus === "approved") approved += 1;
    else if (q.reviewStatus === "pending_review") pendingReview += 1;
    else rejected += 1;

    byDifficulty[q.difficulty] += 1;

    const bucket = byCategory[q.category.name] ?? {
      total: 0,
      easy: 0,
      medium: 0,
      hard: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
    };
    bucket.total += 1;
    if (q.reviewStatus === "approved") {
      bucket.approved += 1;
      bucket[q.difficulty] += 1;
    } else if (q.reviewStatus === "pending_review") {
      bucket.pending += 1;
    } else {
      bucket.rejected += 1;
    }
    byCategory[q.category.name] = bucket;
  }

  // Full match + 3 Super Over reserves (30 unique approved questions):
  // Standard: 4 easy, 12 medium, 14 hard approved
  // Advanced: 10 medium, 20 hard approved
  const insufficientForStandard: string[] = [];
  const insufficientForAdvanced: string[] = [];

  for (const [name, counts] of Object.entries(byCategory)) {
    if (counts.easy < 4 || counts.medium < 12 || counts.hard < 14) {
      insufficientForStandard.push(name);
    }
    if (counts.medium < 10 || counts.hard < 20) {
      insufficientForAdvanced.push(name);
    }
  }

  const duplicateRejections = imports.reduce((sum, row) => sum + row.duplicateCount, 0);

  return {
    total: questions.length,
    approved,
    pendingReview,
    rejected,
    duplicateRejections,
    byCategory,
    byDifficulty,
    insufficientForStandard,
    insufficientForAdvanced,
  };
}
