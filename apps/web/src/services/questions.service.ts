import { ENV } from "@/config/env";

export const QUESTION_REPORT_REASONS = [
  "Incorrect answer",
  "Incorrect question",
  "Multiple correct answers",
  "Spelling or grammar mistake",
  "Outdated information",
  "Wrong category",
  "Other",
] as const;

export type QuestionReportReason = (typeof QUESTION_REPORT_REASONS)[number];

export interface ReportQuestionPayload {
  reason: QuestionReportReason;
  comment?: string;
  deliveryId?: string;
  matchBall?: {
    matchId: string;
    superOverRound: number;
    inningsNumber: number;
    ballNumber: number;
  };
}

export async function reportQuestionApi(
  payload: ReportQuestionPayload,
  csrfToken: string,
): Promise<{ reportId: string; status: string; message: string }> {
  const response = await fetch(`${ENV.API_URL}/api/questions/report`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let msg = "Unable to submit report.";
    try {
      const data = (await response.json()) as { message?: string };
      if (data.message) msg = data.message;
    } catch {}
    throw new Error(msg);
  }

  return response.json() as Promise<{
    reportId: string;
    status: string;
    message: string;
  }>;
}
