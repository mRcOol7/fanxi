"use client";

import type { PreviewPhase } from "@/features/gameplay/previewFixtures";
import { cn } from "@/utils/cn";

interface QuestionCardProps {
  category: string;
  countdownSeconds: number;
  showTimer: boolean;
  questionText: string;
  options: readonly string[];
  phase: PreviewPhase;
  lockedOptionIndex: number | null;
  opponentAnswered: boolean;
  resultSummary: string;
  onSelectOption: (index: number) => void;
}

export function QuestionCard({
  category,
  countdownSeconds,
  showTimer,
  questionText,
  options,
  phase,
  lockedOptionIndex,
  opponentAnswered,
  resultSummary,
  onSelectOption,
}: QuestionCardProps) {
  const isWaitingForStrategy = phase === "strategy_selection";
  const isLocked = phase === "answer_locked" || lockedOptionIndex !== null;
  const isResult = phase === "delivery_result";

  return (
    <section
      aria-label="Delivery Question"
      className="border border-[#D6D2C5] bg-[#FCFAF4] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#D6D2C5]/70 pb-2 text-xs">
        <span className="font-semibold uppercase tracking-wider text-[#185440]">
          {category}
        </span>

        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-[11px] text-[#65685F]">
            Opponent:{" "}
            <strong className={opponentAnswered ? "text-[#185440]" : "text-[#65685F]"}>
              {opponentAnswered ? "Answered" : "Thinking"}
            </strong>
          </span>
          {showTimer && (
            <span className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-0.5 text-xs font-semibold text-[#20251F]">
              {countdownSeconds}s
            </span>
          )}
        </div>
      </div>

      {isWaitingForStrategy ? (
        <p className="py-4 text-center text-sm text-[#65685F]">
          Waiting for batter to lock in strategy before revealing delivery question...
        </p>
      ) : (
        <>
          <h2 className="font-editorial text-lg font-medium leading-snug text-[#20251F] sm:text-xl">
            {questionText}
          </h2>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((opt, idx) => {
              const isSelected = lockedOptionIndex === idx;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={isLocked || isResult}
                  onClick={() => onSelectOption(idx)}
                  aria-pressed={isSelected}
                  className={cn(
                    "min-h-[42px] border px-3 py-2 text-left text-sm font-medium transition-colors",
                    isSelected
                      ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                      : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                    (isLocked || isResult) && !isSelected && "opacity-60 cursor-not-allowed",
                  )}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {phase === "answer_locked" && (
            <p className="text-xs font-medium text-[#185440]">
              Answer locked — waiting for delivery settlement.
            </p>
          )}

          {isResult && (
            <p className="border-t border-[#D6D2C5]/70 pt-2 text-xs text-[#20251F]">
              {resultSummary}
            </p>
          )}
        </>
      )}
    </section>
  );
}
