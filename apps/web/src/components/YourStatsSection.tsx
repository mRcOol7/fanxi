"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { PublicPlayerStats } from "@fanxi/shared";
import { getRatingLevel } from "@fanxi/shared";
import { cn } from "@/utils/cn";

interface YourStatsSectionProps {
  stats: PublicPlayerStats | null;
}

export function YourStatsSection({ stats }: YourStatsSectionProps) {
  const [isOpen, setIsOpen] = useState(false);

  const rating = stats?.rating ?? 1200;
  const level = stats?.level ?? getRatingLevel(rating);
  const category = stats?.category ?? "Mixed";
  const highestRating = stats?.highestRating ?? 1200;
  const matchesPlayed = stats?.matchesPlayed ?? 0;
  const matchesDisplay = String(matchesPlayed);
  const winsDisplay = stats ? String(stats.wins) : "0";
  const lossesDisplay = stats ? String(stats.losses) : "0";
  const drawsDisplay = stats ? String(stats.draws) : "0";
  const winPctDisplay =
    stats && stats.winPercentage !== null ? `${stats.winPercentage}%` : "—";
  const accuracyDisplay =
    stats && stats.accuracy !== null ? `${stats.accuracy}%` : "—";
  const currentStreakDisplay = stats ? String(stats.currentStreak) : "0";
  const bestStreakDisplay = stats ? String(stats.bestStreak) : "0";
  const recentOutcomes = stats?.recentOutcomes ?? [];
  const qualificationMin = stats?.qualificationMinMatches ?? 10;
  const fanLabel = stats?.fanLabel ?? "Anonymous Fan";
  const teamRank = stats?.teamRank ?? null;

  return (
    <section
      aria-labelledby="your-stats-heading"
      className="border-b border-[#D6D2C5] py-4"
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2
            id="your-stats-heading"
            className="font-editorial text-lg font-medium text-[#20251F]"
          >
            Your Stats
          </h2>
          <span className="text-xs text-[#65685F] tabular-nums">
            {stats?.fanNumber ? `${fanLabel} · ` : ""}
            {category}: Rating {rating} ({level}) · {matchesDisplay} ranked
          </span>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-[#65685F]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[#65685F]" />
        )}
      </button>

      {isOpen && (
        <div className="mt-3 border border-[#D6D2C5] bg-[#FCFAF4] p-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D6D2C5]/70 pb-2.5 text-xs">
            <div className="space-y-0.5">
              {stats?.fanNumber ? (
                <div className="font-semibold text-[#20251F] tabular-nums">
                  {fanLabel}
                </div>
              ) : null}
              <div className="text-[#65685F]">
                Franchise:{" "}
                <span className="font-medium text-[#20251F]">
                  {stats?.selectedTeamName ?? "None selected"}
                </span>
                {stats?.teamLockedForSeason && (
                  <span className="ml-1.5 text-[10px] uppercase tracking-wider text-[#185440]">
                    · Season Locked
                  </span>
                )}
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-[#65685F]">
                {category}:{" "}
                <span className="font-semibold text-[#185440]">{rating}</span>{" "}
                <span className="text-[#20251F]">({level})</span>
              </div>
              {stats?.selectedTeamCode && (
                <div className="mt-0.5 text-[11px] text-[#65685F]">
                  {teamRank !== null
                    ? `Team Rank #${teamRank} (${category})`
                    : `Qualification: ${Math.min(matchesPlayed, qualificationMin)}/${qualificationMin} ranked matches`}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCell label="Category Rating" value={`${rating} (${level})`} />
            <StatCell label="Highest Rating" value={String(highestRating)} />
            <StatCell label="Ranked Matches" value={matchesDisplay} />
            <StatCell
              label="W · L · D"
              value={`${winsDisplay} · ${lossesDisplay} · ${drawsDisplay}`}
            />
            <StatCell label="Win %" value={winPctDisplay} />
            <StatCell label="Accuracy" value={accuracyDisplay} />
            <StatCell label="Current Streak" value={currentStreakDisplay} />
            <StatCell label="Best Streak" value={bestStreakDisplay} />
          </div>

          <div className="border-t border-[#D6D2C5]/70 pt-2.5">
            <div className="text-[11px] uppercase tracking-wider text-[#65685F]">
              Recent Ranked Outcomes ({category})
            </div>
            {recentOutcomes.length === 0 ? (
              <p className="mt-1 text-xs text-[#65685F]">
                No ranked matches completed in {category} yet.
              </p>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {recentOutcomes.map((item) => {
                  const sign = item.delta > 0 ? `+${item.delta}` : String(item.delta);
                  const letter =
                    item.result === "win"
                      ? "W"
                      : item.result === "loss"
                        ? "L"
                        : "D";
                  return (
                    <span
                      key={item.matchId}
                      className={cn(
                        "inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-medium tabular-nums",
                        item.result === "win"
                          ? "border-[#185440]/40 bg-[#185440]/10 text-[#185440]"
                          : item.result === "loss"
                            ? "border-[#AB422B]/40 bg-[#AB422B]/10 text-[#AB422B]"
                            : "border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]",
                      )}
                      title={`vs ${item.opponentTeamCode.toUpperCase()} · New rating ${item.newRating}`}
                    >
                      <span>{letter}</span>
                      <span>{sign}</span>
                      <span className="text-[10px] opacity-75">
                        vs {item.opponentTeamCode.toUpperCase()}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D6D2C5] pt-2.5 text-xs">
            <p className="text-[#65685F]">
              Individual category ratings never reset monthly and stay with your browser even if you switch teams.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/history"
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-1 font-medium text-[#20251F] hover:border-[#185440]"
              >
                View Match History
              </Link>
              {stats?.selectedTeamCode && (
                <Link
                  href={`/teams/${stats.selectedTeamCode}/fans?category=${encodeURIComponent(category)}`}
                  className="border border-[#185440] bg-[#F5F2E9] px-3 py-1 font-medium text-[#185440] hover:bg-[#185440] hover:text-[#FCFAF4]"
                >
                  View Team Leaderboard
                </Link>
              )}
            </div>
          </div>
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
