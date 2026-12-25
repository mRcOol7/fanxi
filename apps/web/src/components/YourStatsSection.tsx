"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export function YourStatsSection() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <section aria-labelledby="your-stats-heading" className="border-b border-[#D6D2C5] py-4">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-baseline gap-2.5">
          <h2
            id="your-stats-heading"
            className="font-editorial text-lg font-medium text-[#20251F]"
          >
            Your Stats
          </h2>
          <span className="text-xs text-[#65685F]">0 matches</span>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-[#65685F]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[#65685F]" />
        )}
      </button>

      {isOpen && (
        <div className="mt-3 border border-[#D6D2C5] bg-[#FCFAF4] p-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatCell label="Matches" value="0" />
            <StatCell label="Wins" value="—" />
            <StatCell label="Accuracy" value="—" />
            <StatCell label="Best Score" value="—" />
          </div>
          <p className="mt-3 border-t border-[#D6D2C5] pt-2.5 text-xs text-[#65685F]">
            No matches recorded yet. Your session scorecard will populate once matchmaking is live.
          </p>
        </div>
      )}
    </section>
  );
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-[#65685F]">{label}</div>
      <div className="mt-0.5 text-base font-semibold text-[#20251F] tabular-nums">{value}</div>
    </div>
  );
}
