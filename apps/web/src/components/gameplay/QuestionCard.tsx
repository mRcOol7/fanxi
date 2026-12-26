"use client";

import { useEffect } from "react";
import type { AnswerStatus, PreviewPhase } from "@/features/gameplay/previewFixtures";
import { cn } from "@/utils/cn";

interface QuestionCardProps {
  category: string;
  countdownSeconds: number;
  maxCountdownSeconds: number;
  showTimer: boolean;
  questionText: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
  phase: PreviewPhase;
  answerStatus: AnswerStatus;
  lockedOptionIndex: number | null;
  opponentAnswered: boolean;
  resultSummary: string;
  onSelectOption: (index: number) => void;
  isReported?: boolean;
  onReportQuestion?: () => void;
}

const STATUS_LABELS: Record<AnswerStatus, string> = {
  thinking: "Thinking",
  answer_selected: "Answer selected",
  answer_locked: "Answer locked",
  waiting_for_opponent: "Waiting for opponent",
  both_answered: "Both answered",
  timeout: "Timeout",
  answer_revealed: "Answer revealed",
};

export function QuestionCard({
  category,
  countdownSeconds,
  maxCountdownSeconds,
  showTimer,
  questionText,
  options,
  correctIndex,
  explanation,
  phase,
  answerStatus,
  lockedOptionIndex,
  opponentAnswered,
  resultSummary,
  onSelectOption,
  isReported = false,
  onReportQuestion,
}: QuestionCardProps) {
  const isWaitingForStrategy = phase === "strategy_selection";
  const isLocked = lockedOptionIndex !== null || phase !== "question_active";
  const isRevealed = answerStatus === "answer_revealed";
  const isFinalWarning = showTimer && countdownSeconds <= 3 && countdownSeconds > 0;
  const progressPct =
    maxCountdownSeconds > 0
      ? Math.max(0, Math.min(100, (countdownSeconds / maxCountdownSeconds) * 100))
      : 0;

  useEffect(() => {
    if (isWaitingForStrategy || isLocked) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      if (event.key >= "1" && event.key <= "4") {
        const idx = Number(event.key) - 1;
        if (idx >= 0 && idx < options.length) {
          event.preventDefault();
          onSelectOption(idx);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isWaitingForStrategy, isLocked, options.length, onSelectOption]);

  return (
    <section
      aria-label="Delivery Question"
      className="border border-[#D6D2C5] bg-[#FCFAF4] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D2C5]/70 pb-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold uppercase tracking-wider text-[#185440]">
            {category}
          </span>
          <span className="text-[11px] text-[#65685F]">
            · {STATUS_LABELS[answerStatus]}
          </span>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-[11px] text-[#65685F]">
            Opponent:{" "}
            <strong className={opponentAnswered ? "text-[#185440]" : "text-[#65685F]"}>
              {opponentAnswered ? "Locked" : "Thinking"}
            </strong>
          </span>
          {showTimer && (
            <span
              className={cn(
                "border px-2 py-0.5 text-xs font-semibold transition-colors",
                isFinalWarning
                  ? "border-[#AB422B] bg-[#AB422B]/10 text-[#AB422B]"
                  : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
              )}
            >
              {countdownSeconds}s
            </span>
          )}
        </div>
      </div>

      {/* Countdown Progress Bar */}
      {showTimer && (
        <div className="h-1 w-full bg-[#D6D2C5]/50">
          <div
            className={cn(
              "h-full transition-all duration-300",
              isFinalWarning ? "bg-[#AB422B]" : "bg-[#185440]",
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {isWaitingForStrategy ? (
        <p className="py-4 text-center text-sm text-[#65685F]">
          Waiting for batting strategy lock before revealing delivery question...
        </p>
      ) : (
        <>
          <h2 className="font-editorial text-lg font-medium leading-snug text-[#20251F] sm:text-xl">
            {questionText}
          </h2>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((opt, idx) => {
              const isSelected = lockedOptionIndex === idx;
              const isCorrectOption = isRevealed && idx === correctIndex;
              const isWrongSelection = isRevealed && isSelected && idx !== correctIndex;

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={isLocked}
                  onClick={() => onSelectOption(idx)}
                  aria-pressed={isSelected}
                  className={cn(
                    "flex min-h-[42px] items-center gap-2.5 border px-3 py-2 text-left text-sm font-medium transition-colors",
                    isCorrectOption
                      ? "border-[#185440] bg-[#185440]/15 text-[#185440]"
                      : isWrongSelection
                        ? "border-[#AB422B] bg-[#AB422B]/10 text-[#AB422B]"
                        : isSelected
                          ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                          : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                    isLocked && !isSelected && !isCorrectOption && "opacity-65 cursor-not-allowed",
                  )}
                >
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center border border-current/30 text-[11px] tabular-nums">
                    {idx + 1}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>

          {!isRevealed && lockedOptionIndex !== null && (
            <p className="text-xs font-medium text-[#65685F]">
              Answer locked — waiting for opponent before revealing result.
            </p>
          )}

          {isRevealed && (
            <div className="border-t border-[#D6D2C5]/70 pt-2.5 text-xs space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <div className="font-semibold text-[#185440]">
                  {resultSummary} · Answer: {options[correctIndex]}
                </div>
                {onReportQuestion && (
                  <button
                    type="button"
                    disabled={isReported}
                    onClick={onReportQuestion}
                    className="shrink-0 text-[11px] text-[#65685F] underline underline-offset-2 hover:text-[#20251F] disabled:no-underline disabled:opacity-60"
                  >
                    {isReported ? "Reported" : "Report question"}
                  </button>
                )}
              </div>
              <p className="text-[#65685F]">{explanation}</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
