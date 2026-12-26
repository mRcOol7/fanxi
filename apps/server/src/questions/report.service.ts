import { Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { ensureRedisConnected, redis } from "../config/redis";
import { AppError } from "../middleware/error.middleware";

export const QUESTION_REPORT_REASONS = [
  "Incorrect answer",
  "Incorrect question",
  "Multiple correct answers",
  "Spelling or grammar mistake",
  "Outdated information",
  "Wrong category",
  "Other",
] as const;

const REPORT_REF_TTL_SECONDS = 24 * 60 * 60;

function reportRefKey(playerId: string, deliveryId: string): string {
  return `fanxi:report-ref:${playerId}:${deliveryId}`;
}

export async function registerReportableDelivery(params: {
  playerId: string;
  deliveryId: string;
  questionId: string;
  matchId?: string | null;
}): Promise<void> {
  if (!params.playerId || !params.deliveryId || !params.questionId) return;
  try {
    await ensureRedisConnected();
    await redis.set(
      reportRefKey(params.playerId, params.deliveryId),
      JSON.stringify({
        questionId: params.questionId,
        matchId: params.matchId ?? null,
      }),
      "EX",
      REPORT_REF_TTL_SECONDS,
    );
  } catch {
    // Non-fatal
  }
}

export async function submitQuestionReport(params: {
  playerId: string;
  reason: string;
  comment?: string;
  deliveryId?: string;
  matchBall?: {
    matchId: string;
    superOverRound: number;
    inningsNumber: number;
    ballNumber: number;
  };
}): Promise<{ reportId: string; status: string }> {
  let questionId: string | null = null;
  let resolvedMatchId: string | null = null;

  if (params.deliveryId) {
    await ensureRedisConnected();
    const raw = await redis.get(reportRefKey(params.playerId, params.deliveryId));
    if (!raw) {
      throw new AppError(
        "This question cannot be reported until its answer has been revealed.",
        403,
      );
    }
    const parsed = JSON.parse(raw) as {
      questionId?: string;
      matchId?: string | null;
    };
    questionId = parsed.questionId ?? null;
    resolvedMatchId = parsed.matchId ?? null;
  } else if (params.matchBall) {
    const match = await prisma.multiplayerMatch.findUnique({
      where: { id: params.matchBall.matchId },
      select: { id: true, playerAId: true, playerBId: true },
    });
    if (!match) {
      throw new AppError("Match record not found.", 404);
    }
    if (
      match.playerAId !== params.playerId &&
      match.playerBId !== params.playerId
    ) {
      throw new AppError("You are not authorized to report from this match.", 403);
    }
    const delivery = await prisma.multiplayerDelivery.findUnique({
      where: {
        matchId_superOverRound_inningsNumber_ballNumber: {
          matchId: params.matchBall.matchId,
          superOverRound: params.matchBall.superOverRound,
          inningsNumber: params.matchBall.inningsNumber,
          ballNumber: params.matchBall.ballNumber,
        },
      },
      select: { questionId: true },
    });
    if (!delivery) {
      throw new AppError("Delivery record not found.", 404);
    }
    questionId = delivery.questionId;
    resolvedMatchId = match.id;
  } else {
    throw new AppError("A revealed delivery reference is required.", 400);
  }

  if (!questionId) {
    throw new AppError("This question cannot be reported.", 400);
  }

  const questionExists = await prisma.question.findUnique({
    where: { id: questionId },
    select: { id: true },
  });
  if (!questionExists) {
    throw new AppError(
      "Procedurally generated questions do not support static reporting.",
      400,
    );
  }

  const trimmedComment = params.comment?.trim() || null;

  try {
    const created = await prisma.questionReport.create({
      data: {
        questionId,
        playerId: params.playerId,
        matchId: resolvedMatchId,
        reason: params.reason,
        comment: trimmedComment,
        status: "pending",
      },
    });
    return { reportId: created.id, status: created.status };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new AppError("You have already reported this question.", 409);
    }
    throw err;
  }
}
