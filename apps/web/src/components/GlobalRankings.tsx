"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { RANKING_PERIODS, type RankingPeriod } from "@/config/game";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { TeamLogo } from "@/components/TeamLogo";
import { cn } from "@/utils/cn";

interface GlobalRankingsProps {
  selectedTeamId: TeamId | null;
}

export function GlobalRankings({ selectedTeamId }: GlobalRankingsProps) {
  const [period, setPeriod] = useState<RankingPeriod>("Season");
  const [showRatingsInfo, setShowRatingsInfo] = useState(false);
  const [expandedTeamId, setExpandedTeamId] = useState<TeamId | null>(null);

  const toggleRow = (teamId: TeamId) => {
    setExpandedTeamId((prev) => (prev === teamId ? null : teamId));
  };

  return (
    <section aria-labelledby="global-rankings-heading" className="py-6">
      {/* Header + Period Tabs */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2
            id="global-rankings-heading"
            className="font-editorial text-xl font-semibold text-[#20251F]"
          >
            Global Rankings
          </h2>
          <p className="mt-0.5 text-xs text-[#65685F]">
            Provisional standings — live ratings begin when ranked matches open.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Ranking Period"
          className="inline-flex border-b border-[#D6D2C5] text-xs"
        >
          {RANKING_PERIODS.map((tab) => {
            const isActive = tab === period;
            return (
              <button
                key={tab}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setPeriod(tab)}
                className={cn(
                  "px-2.5 py-1.5 transition-colors -mb-px border-b-2",
                  isActive
                    ? "border-[#185440] font-semibold text-[#20251F]"
                    : "border-transparent text-[#65685F] hover:text-[#20251F]",
                )}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* How Ratings Work Accordion */}
      <div className="mt-3 border-y border-[#D6D2C5] py-2">
        <button
          type="button"
          onClick={() => setShowRatingsInfo((prev) => !prev)}
          aria-expanded={showRatingsInfo}
          className="flex w-full items-center justify-between text-xs font-medium text-[#65685F] hover:text-[#20251F]"
        >
          <span>How ratings work</span>
          {showRatingsInfo ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showRatingsInfo && (
          <p className="mt-2 text-xs leading-relaxed text-[#65685F]">
            Each ranked Brain Cricket match updates the participating franchises&apos; collective
            rating based on match outcome, opponent strength, and run-rate efficiency. Teams remain
            unranked (provisional) until ranked play begins for the selected {period.toLowerCase()}{" "}
            window.
          </p>
        )}
      </div>

      {/* Flat Scorecard List */}
      <div className="mt-2 divide-y divide-[#D6D2C5] border-b border-[#D6D2C5]">
        {IPL_TEAMS.map((team, index) => {
          const isSelected = team.id === selectedTeamId;
          const isExpanded = team.id === expandedTeamId;

          return (
            <div
              key={team.id}
              className={cn(
                "transition-colors",
                isSelected ? "border-l-2 border-l-[#185440] bg-[#FCFAF4]" : "bg-transparent",
              )}
            >
              <button
                type="button"
                onClick={() => toggleRow(team.id)}
                aria-expanded={isExpanded}
                className="flex w-full items-center gap-3 px-2.5 py-2.5 text-left hover:bg-[#FCFAF4]/70"
              >
                <span className="w-5 shrink-0 text-xs text-[#65685F] tabular-nums">
                  {index + 1}.
                </span>

                <TeamLogo team={team} size="sm" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-medium text-[#20251F]">
                      {team.fullName}
                    </span>
                    {isSelected && (
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
                        Your Team
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#65685F] tabular-nums">
                    0 games · —% accuracy
                  </div>
                  {/* Thin rating indicator */}
                  <div className="mt-1.5 h-1 w-full bg-[#D6D2C5]/60">
                    <div className="h-full w-0 bg-[#185440]" />
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-xs font-semibold text-[#65685F] tabular-nums">—</div>
                  <div className="text-[10px] uppercase tracking-wider text-[#65685F]">
                    Unranked
                  </div>
                </div>

                <span className="shrink-0 text-[#65685F]">
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>

              {isExpanded && (
                <div className="border-t border-[#D6D2C5]/60 bg-[#FCFAF4] px-4 py-3 text-xs">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <span className="text-[#65685F]">Period</span>
                      <div className="mt-0.5 font-medium text-[#20251F]">{period}</div>
                    </div>
                    <div>
                      <span className="text-[#65685F]">Matches</span>
                      <div className="mt-0.5 font-medium text-[#20251F] tabular-nums">0</div>
                    </div>
                    <div>
                      <span className="text-[#65685F]">Win Rate</span>
                      <div className="mt-0.5 font-medium text-[#20251F] tabular-nums">—</div>
                    </div>
                    <div>
                      <span className="text-[#65685F]">Avg Run Rate</span>
                      <div className="mt-0.5 font-medium text-[#20251F] tabular-nums">—</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
