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
    <section aria-labelledby="global-rankings-heading" className="py-5">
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
          <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#65685F]">
            <p>
              Every player starts at <strong className="text-[#20251F]">1200</strong> in each quiz
              category (Standard and Advanced share the same category rating, while Mixed has its
              own). Individual ratings are permanent — they never reset monthly or when you switch
              IPL teams.
            </p>
            <p>
              <strong className="text-[#20251F]">How Elo updates work:</strong> Your expected score
              depends on your opponent&apos;s pre-match rating. Your first{" "}
              <strong className="text-[#20251F]">20 ranked matches</strong> in a category use
              placement factor <strong className="text-[#20251F]">K = 40</strong>; from match 21
              onward, <strong className="text-[#20251F]">K = 16</strong>. Wins always gain at least
              +1, normal losses drop at least -1, and draws can raise, lower, or hold your rating
              depending on opponent strength. Forfeiting a ranked match applies{" "}
              <strong className="text-[#20251F]">2× the normal loss</strong> (while the winner
              receives the normal gain).
            </p>
            <p>
              <strong className="text-[#20251F]">Example:</strong> If a 1200 player faces a 1300
              opponent during placement matches (K = 40), their expected score is 0.36. Winning
              earns +26 (to 1226); losing normally drops -14 (to 1186), or -28 on a forfeit.
            </p>
            <p>
              <strong className="text-[#20251F]">Levels:</strong> Below 1100 Beginner · 1100–1199
              Learner · 1200–1299 Average · 1300–1399 Good · 1400–1499 Strong · 1500–1599 Expert ·
              1600–1699 Master · 1700+ Legend.
            </p>
            <p>
              <strong className="text-[#20251F]">Unranked matches:</strong> Practice matches,
              Play a Friend rooms, rematches, cancelled matches, and abandoned games never change
              ratings. Team rankings for the {period.toLowerCase()} window will unlock in the next
              phase.
            </p>
          </div>
        )}
      </div>

      {/* Flat Scorecard List */}
      <div className="mt-1 divide-y divide-[#D6D2C5] border-b border-[#D6D2C5]">
        {IPL_TEAMS.map((team) => {
          const isSelected = team.id === selectedTeamId;
          const isExpanded = team.id === expandedTeamId;
          const hasStats = false;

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
                <TeamLogo team={team} size="md" fallbackMode="monogram" className="shrink-0" />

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
                  <div className="mt-0.5 text-[11px] text-[#65685F]">No matches yet</div>
                  {hasStats && (
                    <div className="mt-1.5 h-1 w-full bg-[#D6D2C5]/60">
                      <div className="h-full w-0 bg-[#185440]" />
                    </div>
                  )}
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
