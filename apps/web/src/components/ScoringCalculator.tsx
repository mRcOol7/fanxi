"use client";

import { useState } from "react";
import {
  calculatePublicDeliveryOutcome,
  type PublicStrategy,
} from "@/utils/calculators";
import { cn } from "@/utils/cn";

const STRATEGIES: Array<{ id: PublicStrategy; label: string }> = [
  { id: "defensive", label: "Defensive" },
  { id: "balanced", label: "Balanced" },
  { id: "aggressive", label: "Aggressive" },
];

export function ScoringCalculator() {
  const [strategy, setStrategy] = useState<PublicStrategy>("balanced");
  const [batterCorrect, setBatterCorrect] = useState(true);
  const [bowlerCorrect, setBowlerCorrect] = useState(false);

  const outcome = calculatePublicDeliveryOutcome(
    batterCorrect,
    bowlerCorrect,
    strategy,
  );

  return (
    <div className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* Strategy */}
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
            Strategy
          </span>
          <div className="mt-1.5 flex border border-[#D6D2C5] bg-[#F5F2E9]">
            {STRATEGIES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStrategy(s.id)}
                aria-pressed={strategy === s.id}
                className={cn(
                  "flex-1 px-2 py-1.5 text-xs font-medium transition-colors",
                  strategy === s.id
                    ? "bg-[#185440] text-[#FCFAF4]"
                    : "text-[#65685F] hover:text-[#20251F]",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Batter */}
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
            Batter
          </span>
          <div className="mt-1.5 flex border border-[#D6D2C5] bg-[#F5F2E9]">
            {[
              { label: "Correct", val: true },
              { label: "Wrong", val: false },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setBatterCorrect(item.val)}
                aria-pressed={batterCorrect === item.val}
                className={cn(
                  "flex-1 px-2 py-1.5 text-xs font-medium transition-colors",
                  batterCorrect === item.val
                    ? "bg-[#20251F] text-[#FCFAF4]"
                    : "text-[#65685F] hover:text-[#20251F]",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bowler */}
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
            Bowler
          </span>
          <div className="mt-1.5 flex border border-[#D6D2C5] bg-[#F5F2E9]">
            {[
              { label: "Correct", val: true },
              { label: "Wrong", val: false },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setBowlerCorrect(item.val)}
                aria-pressed={bowlerCorrect === item.val}
                className={cn(
                  "flex-1 px-2 py-1.5 text-xs font-medium transition-colors",
                  bowlerCorrect === item.val
                    ? "bg-[#20251F] text-[#FCFAF4]"
                    : "text-[#65685F] hover:text-[#20251F]",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[#D6D2C5] pt-3">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#65685F]">
            Delivery Outcome
          </span>
          <div
            className={cn(
              "font-editorial text-xl font-semibold tabular-nums",
              outcome.isWicket ? "text-[#AB422B]" : "text-[#185440]",
            )}
          >
            {outcome.label}
          </div>
        </div>
        <p className="max-w-md text-xs text-[#20251F]">{outcome.explanation}</p>
      </div>
    </div>
  );
}
