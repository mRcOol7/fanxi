"use client";

import type { PreviewRole } from "@/features/gameplay/previewFixtures";
import type { PublicStrategy } from "@/utils/calculators";
import { cn } from "@/utils/cn";

interface StrategySelectorProps {
  role: PreviewRole;
  opponentShortName?: string;
  selectedStrategy: PublicStrategy;
  defensiveLeft: number;
  timerSeconds: number;
  showTimer: boolean;
  disabled: boolean;
  onSelectStrategy: (strategy: PublicStrategy) => void;
}

const STRATEGIES: Array<{ id: PublicStrategy; label: string }> = [
  { id: "defensive", label: "Defensive" },
  { id: "balanced", label: "Balanced" },
  { id: "aggressive", label: "Aggressive" },
];

export function StrategySelector({
  role,
  opponentShortName = "Opponent",
  selectedStrategy,
  defensiveLeft,
  timerSeconds,
  showTimer,
  disabled,
  onSelectStrategy,
}: StrategySelectorProps) {
  if (role === "bowling") {
    const stratName =
      selectedStrategy.charAt(0).toUpperCase() + selectedStrategy.slice(1);
    return (
      <section
        aria-label="Opponent Strategy"
        className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-2 sm:px-4"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[#20251F]">
            {showTimer
              ? `${opponentShortName} is choosing a batting strategy.`
              : `${opponentShortName} selected ${stratName}`}
          </span>
          {showTimer && (
            <span className="font-semibold text-[#185440] tabular-nums">
              {timerSeconds}s
            </span>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Batting Strategy"
      className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-2.5 sm:px-4"
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold uppercase tracking-wider text-[#65685F]">
          Batting Strategy
        </span>
        <span className="text-[#65685F] tabular-nums">
          Defensive left: <strong className="text-[#20251F]">{defensiveLeft}</strong>
          {showTimer && (
            <>
              {" "}
              ·{" "}
              <strong
                className={timerSeconds <= 1 ? "text-[#AB422B]" : "text-[#185440]"}
              >
                {timerSeconds}s
              </strong>
            </>
          )}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {STRATEGIES.map((s) => {
          const isSelected = selectedStrategy === s.id;
          const isDefExhausted = s.id === "defensive" && defensiveLeft <= 0;
          const btnDisabled = disabled || isDefExhausted;

          return (
            <button
              key={s.id}
              type="button"
              disabled={btnDisabled}
              onClick={() => onSelectStrategy(s.id)}
              aria-pressed={isSelected}
              className={cn(
                "min-h-[38px] border px-2 py-1.5 text-xs font-medium transition-colors",
                isSelected
                  ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                  : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                btnDisabled && !isSelected && "opacity-45 cursor-not-allowed",
              )}
            >
              {s.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
