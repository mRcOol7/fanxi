"use client";

import { useState } from "react";
import { X } from "lucide-react";
import {
  QUESTION_REPORT_REASONS,
  reportQuestionApi,
  type QuestionReportReason,
  type ReportQuestionPayload,
} from "@/services/questions.service";

interface ReportQuestionModalProps {
  questionText: string;
  deliveryId?: string;
  matchBall?: ReportQuestionPayload["matchBall"];
  csrfToken: string;
  onClose: () => void;
  onSubmitted: () => void;
}

export function ReportQuestionModal({
  questionText,
  deliveryId,
  matchBall,
  csrfToken,
  onClose,
  onSubmitted,
}: ReportQuestionModalProps) {
  const [reason, setReason] = useState<QuestionReportReason>(
    QUESTION_REPORT_REASONS[0],
  );
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await reportQuestionApi(
        {
          reason,
          comment: comment.trim() || undefined,
          deliveryId,
          matchBall,
        },
        csrfToken,
      );
      setSuccessMsg(res.message);
      onSubmitted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit report.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-question-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/40 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#D6D2C5] pb-2.5">
          <h2
            id="report-question-title"
            className="font-editorial text-lg font-semibold text-[#20251F]"
          >
            Report Question
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="p-1 text-[#65685F] hover:text-[#20251F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="border border-[#D6D2C5]/70 bg-[#F5F2E9] px-3 py-2 text-xs text-[#20251F]">
          {questionText}
        </p>

        {successMsg ? (
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#185440]">{successMsg}</p>
            <button
              type="button"
              onClick={onClose}
              className="w-full bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4]"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-xs">
            <div>
              <label
                htmlFor="report-reason"
                className="block font-medium text-[#20251F] mb-1"
              >
                Reason
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) =>
                  setReason(e.target.value as QuestionReportReason)
                }
                className="w-full border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-2 text-xs text-[#20251F]"
              >
                {QUESTION_REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="report-comment"
                className="block font-medium text-[#20251F] mb-1"
              >
                Optional comment ({comment.length}/300)
              </label>
              <textarea
                id="report-comment"
                value={comment}
                maxLength={300}
                rows={3}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share a brief note if helpful..."
                className="w-full border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-2 text-xs text-[#20251F]"
              />
            </div>

            {error && <p className="text-[#AB422B]">{error}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-1.5 font-medium text-[#20251F]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bg-[#185440] px-4 py-1.5 font-semibold text-[#FCFAF4] disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
