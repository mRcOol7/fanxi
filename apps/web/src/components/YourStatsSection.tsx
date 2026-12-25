"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { PublicPlayerStats } from "@fanxi/shared";

interface YourStatsSectionProps {
  stats: PublicPlayerStats | null;
}

export function YourStatsSection({ stats }: YourStatsSectionProps) {
  const [isOpen, setIsOpen] = useState(false);

  const ratingDisplay = stats ? String(stats.rating) : "1200";
  const matchesDisplay = stats ? String(stats.matchesPlayed) : "0";
  const winsDisplay = stats ? String(stats.wins) : "0";
  const lossesDisplay = stats ? String(stats.losses) : "0";
  const drawsDisplay = stats ? String(stats.draws) : "0";
  const accuracyDisplay =
    stats && stats.accuracy !== null ? `${stats.accuracy}%` : "Unavailable";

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
          <span className="text-xs text-[#65685F] tabular-nums">
            {matchesDisplay} matches · Rating {ratingDisplay}
          </span>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-[#65685F]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[#65685F]" />
        )}
      </button>

      {isOpen && (
        <div className="mt-3 border border-[#D6D2C5] bg-[#FCFAF4] p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D6D2C5]/70 pb-2.5 text-xs">
            <span className="text-[#65685F]">
              Franchise:{" "}
              <span className="font-medium text-[#20251F]">
                {stats?.selectedTeamName ?? "None selected"}
              </span>
            </span>
            <span className="text-[#65685F] tabular-nums">
              Rating: <span className="font-semibold text-[#185440]">{ratingDisplay}</span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <StatCell label="Matches" value={matchesDisplay} />
            <StatCell label="Wins" value={winsDisplay} />
            <StatCell label="Losses" value={lossesDisplay} />
            <StatCell label="Draws" value={drawsDisplay} />
            <StatCell label="Accuracy" value={accuracyDisplay} />
          </div>

          <p className="mt-3 border-t border-[#D6D2C5] pt-2.5 text-xs text-[#65685F]">
            Your progress is saved in this browser.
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
      <div className="mt-0.5 text-sm font-semibold text-[#20251F] tabular-nums">{value}</div>
    </div>
  );
}
