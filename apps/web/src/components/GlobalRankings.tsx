"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, RefreshCw, Search, X } from "lucide-react";
import {
  SOCKET_EVENTS,
  type TeamLeaderboardPeriodParam,
  type TeamLeaderboardResponse,
  type TeamLeaderboardRow,
} from "@fanxi/shared";
import { RANKING_PERIODS, type RankingPeriod } from "@/config/game";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { TeamLogo } from "@/components/TeamLogo";
import { fetchTeamLeaderboard } from "@/services/rankings.service";
import { createSocketClient } from "@/services/socket.service";
import { cn } from "@/utils/cn";

interface GlobalRankingsProps {
  selectedTeamId: TeamId | null;
}

const PERIOD_TO_PARAM: Record<RankingPeriod, TeamLeaderboardPeriodParam> = {
  Season: "season",
  "This Week": "week",
  "All Time": "all-time",
};

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return "Resetting…";
  const totalMinutes = Math.floor(remainingMs / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}

export function GlobalRankings({ selectedTeamId }: GlobalRankingsProps) {
  const [period, setPeriod] = useState<RankingPeriod>("Season");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "qualified" | "provisional">("all");
  const [showRatingsInfo, setShowRatingsInfo] = useState(false);
  const [expandedTeamId, setExpandedTeamId] = useState<TeamId | null>(null);
  const [data, setData] = useState<TeamLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rolloverTriggeredRef = useRef<string | null>(null);

  const periodParam = PERIOD_TO_PARAM[period];

  const loadLeaderboard = useCallback(
    async (targetPeriod: TeamLeaderboardPeriodParam, isBackground = false) => {
      const seq = ++requestSeqRef.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!isBackground) {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchTeamLeaderboard(targetPeriod, controller.signal);
        if (seq !== requestSeqRef.current) return;
        setData(res);
        setClockOffsetMs(res.serverNowMs - Date.now());
        setNowMs(Date.now());
        rolloverTriggeredRef.current = null;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (seq !== requestSeqRef.current) return;
        setError(
          err instanceof Error ? err.message : "Unable to load team rankings.",
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [],
  );

  // Fetch when tab changes
  useEffect(() => {
    void loadLeaderboard(periodParam, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [periodParam, loadLeaderboard]);

  // Debounced refresh on Socket.IO leaderboard invalidation, reconnect, and window focus
  useEffect(() => {
    const scheduleRefresh = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        void loadLeaderboard(periodParam, true);
      }, 400);
    };

    const socket = createSocketClient();
    const handleLeaderboardEvent = () => scheduleRefresh();
    const handleReconnect = () => scheduleRefresh();

    socket.on(SOCKET_EVENTS.TEAM_LEADERBOARD_UPDATED, handleLeaderboardEvent);
    socket.on("connect", handleReconnect);

    const handleFocus = () => scheduleRefresh();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        scheduleRefresh();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      socket.off(SOCKET_EVENTS.TEAM_LEADERBOARD_UPDATED, handleLeaderboardEvent);
      socket.off("connect", handleReconnect);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      socket.disconnect();
    };
  }, [periodParam, loadLeaderboard]);

  // Synchronized countdown ticker & automatic period rollover
  useEffect(() => {
    if (!data?.endsAtMs) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(interval);
  }, [data?.endsAtMs]);

  useEffect(() => {
    if (!data?.endsAtMs) return;
    const serverNow = nowMs + clockOffsetMs;
    if (serverNow >= data.endsAtMs) {
      const key = `${data.period}:${data.periodKey}`;
      if (rolloverTriggeredRef.current !== key) {
        rolloverTriggeredRef.current = key;
        void loadLeaderboard(periodParam, true);
      }
    }
  }, [nowMs, clockOffsetMs, data, periodParam, loadLeaderboard]);

  const toggleRow = (teamId: TeamId) => {
    setExpandedTeamId((prev) => (prev === teamId ? null : teamId));
  };

  // Relative rating bar range for qualified teams
  const qualifiedRange = useMemo(() => {
    const qualified = (data?.teams ?? []).filter((t) => t.status === "qualified");
    if (qualified.length === 0) return { min: 1450, max: 1550 };
    const ratings = qualified.map((t) => t.adjustedRating);
    const min = Math.min(...ratings);
    const max = Math.max(...ratings);
    return { min, max };
  }, [data?.teams]);

  const displayTeams: TeamLeaderboardRow[] = useMemo(() => {
    if (data && data.period === periodParam) {
      return data.teams;
    }
    return IPL_TEAMS.map((t) => ({
      rank: null,
      teamCode: t.id,
      shortName: t.shortName,
      fullName: t.fullName,
      logoPath: t.logoPath,
      primaryColor: "#185440",
      status: "unranked" as const,
      adjustedRating: 1500,
      roundedRating: 1500,
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      winPercentage: null,
      accuracy: null,
      currentStreak: 0,
      bestStreak: 0,
      qualificationThreshold: 300,
      qualificationProgress: 0,
      recentOutcomes: [],
    }));
  }, [data, periodParam]);

  const filteredTeams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayTeams.filter((row) => {
      if (statusFilter === "qualified" && row.status !== "qualified") return false;
      if (statusFilter === "provisional" && row.status !== "provisional") return false;
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        row.shortName.toLowerCase().includes(q) ||
        row.teamCode.toLowerCase().includes(q)
      );
    });
  }, [displayTeams, searchQuery, statusFilter]);

  const periodSubtitle = useMemo(() => {
    if (!data || data.period !== periodParam) {
      return loading ? "Loading standings…" : "Standings unavailable.";
    }
    if (data.period === "all-time" || !data.endsAtMs) {
      return "All-time standings · Never resets";
    }
    const remainingMs = data.endsAtMs - (nowMs + clockOffsetMs);
    const label =
      data.period === "season"
        ? `${data.displayName} season`
        : "This week";
    return `${label} · Ends in ${formatCountdown(remainingMs)}`;
  }, [data, periodParam, loading, nowMs, clockOffsetMs]);

  const matchesSubtitle = useMemo(() => {
    if (!data || data.period !== periodParam) return null;
    const matchWord = data.totalMatches === 1 ? "match" : "matches";
    return `${data.totalMatches.toLocaleString()} ${matchWord} played. Teams qualify after ${data.qualificationThreshold} matches.`;
  }, [data, periodParam]);

  const thresholds = data?.thresholds ?? {
    season: 300,
    week: 100,
    allTime: 1000,
  };
  const dailyLimit = data?.dailyLimit ?? 40;

  return (
    <section aria-labelledby="global-rankings-heading" className="py-5">
      {/* Header + Period Tabs */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-3">
            <h2
              id="global-rankings-heading"
              className="font-editorial text-xl font-semibold text-[#20251F]"
            >
              Global Rankings
            </h2>
            <Link
              href="/hall-of-fame"
              className="text-xs font-medium text-[#185440] underline underline-offset-2 hover:text-[#20251F]"
            >
              Hall of Fame
            </Link>
          </div>
          <p className="mt-0.5 text-xs text-[#65685F] tabular-nums">
            {periodSubtitle}
          </p>
          {matchesSubtitle && (
            <p className="mt-0.5 text-[11px] text-[#65685F] tabular-nums">
              {matchesSubtitle}
            </p>
          )}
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
          <div className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-[#65685F]">
            <div>
              <div className="font-semibold text-[#20251F]">Your individual rating</div>
              <p className="mt-0.5">
                Every player starts at <strong className="text-[#20251F]">1200</strong> per quiz
                category (never resets monthly or on team changes). Your first 20 ranked matches in
                a category use placement factor K = 40; from match 21 onward, K = 16. Forfeits apply
                a 2× loss penalty to the forfeiting player.
              </p>
            </div>

            <div>
              <div className="font-semibold text-[#20251F]">IPL team rankings</div>
              <p className="mt-0.5">
                All 10 franchises start each period at{" "}
                <strong className="text-[#20251F]">1500</strong>. Beating higher-rated rivals
                earns more rating points. All ranked categories contribute, and team knowledge
                accuracy is tracked separately from Elo. Displayed leaderboard ratings apply a
                provisional adjustment until teams build sample size. Each anonymous player can
                contribute up to{" "}
                <strong className="text-[#20251F]">{dailyLimit} eligible matches per day</strong>{" "}
                (IST), and both players must be eligible.
              </p>
            </div>

            <div>
              <div className="font-semibold text-[#20251F]">Qualification &amp; resets</div>
              <p className="mt-0.5">
                Teams qualify for official ranks after{" "}
                <strong className="text-[#20251F]">{thresholds.season} matches</strong> in Season
                (resets 1st of every month at 00:00 IST),{" "}
                <strong className="text-[#20251F]">{thresholds.week} matches</strong> in This Week
                (resets Monday 00:00 IST), and{" "}
                <strong className="text-[#20251F]">{thresholds.allTime} matches</strong> in All
                Time (permanent). Practice, Play a Friend, rematches, same-team matches, and
                abandoned games never affect ratings.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Error Banner (only when no data loaded yet) */}
      {error && !data && (
        <div className="mt-3 flex items-center justify-between border border-[#AB422B]/50 bg-[#FCFAF4] px-3 py-2.5 text-xs text-[#AB422B]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadLeaderboard(periodParam, false)}
            className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1 font-medium text-[#20251F] hover:bg-[#EAE5D7]"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Leaderboard Search & Filter */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[160px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#65685F]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search team..."
            aria-label="Search teams in leaderboard"
            className="w-full border border-[#D6D2C5] bg-[#FCFAF4] py-1.5 pl-8 pr-7 text-xs text-[#20251F] placeholder:text-[#65685F] focus:border-[#185440] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear team search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#65685F] hover:text-[#20251F]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex border border-[#D6D2C5] bg-[#FCFAF4] text-[11px]">
          {(
            [
              { id: "all", label: "All" },
              { id: "qualified", label: "Qualified" },
              { id: "provisional", label: "Provisional" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={cn(
                "px-2 py-1 font-medium transition-colors",
                statusFilter === f.id
                  ? "bg-[#185440] text-[#FCFAF4]"
                  : "text-[#65685F] hover:text-[#20251F]",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Flat Scorecard List */}
      <div className="mt-1 divide-y divide-[#D6D2C5] border-b border-[#D6D2C5]">
        {filteredTeams.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#65685F] space-y-2">
            <p>
              No teams match{searchQuery.trim() ? ` "${searchQuery.trim()}"` : " this filter"}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("all");
              }}
              className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-1 text-xs font-medium text-[#20251F] hover:border-[#185440]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredTeams.map((row) => {
          const teamId = row.teamCode as TeamId;
          const teamMeta =
            IPL_TEAMS.find((t) => t.id === teamId) ?? IPL_TEAMS[0]!;

          const isSelected = teamId === selectedTeamId;
          const isExpanded = teamId === expandedTeamId;

          const barPercent =
            row.status === "qualified"
              ? qualifiedRange.max > qualifiedRange.min
                ? 25 +
                  ((row.adjustedRating - qualifiedRange.min) /
                    (qualifiedRange.max - qualifiedRange.min)) *
                    75
                : 75
              : row.status === "provisional"
                ? Math.max(4, Math.round(row.qualificationProgress * 100))
                : 0;

          return (
            <div
              key={teamId}
              className={cn(
                "transition-colors",
                isSelected
                  ? "border-l-2 border-l-[#185440] bg-[#FCFAF4]"
                  : "bg-transparent",
              )}
            >
              <button
                type="button"
                onClick={() => toggleRow(teamId)}
                aria-expanded={isExpanded}
                className="flex w-full items-center gap-3 px-2.5 py-2.5 text-left hover:bg-[#FCFAF4]/70"
              >
                <span className="w-5 shrink-0 text-center text-xs font-semibold text-[#65685F] tabular-nums">
                  {row.rank !== null ? row.rank : "—"}
                </span>

                <TeamLogo
                  team={teamMeta}
                  size="md"
                  fallbackMode="monogram"
                  className="shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-medium text-[#20251F]">
                      {row.fullName}
                    </span>
                    {isSelected && (
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
                        Your Team
                      </span>
                    )}
                  </div>

                  {row.status === "unranked" ? (
                    <div className="mt-0.5 text-[11px] text-[#65685F]">
                      No matches yet
                    </div>
                  ) : row.status === "provisional" ? (
                    <>
                      <div className="mt-0.5 text-[11px] text-[#65685F] tabular-nums">
                        {row.matchesPlayed}/{row.qualificationThreshold} qualifying
                        matches
                        {row.accuracy !== null ? ` · ${row.accuracy}% accuracy` : ""}
                      </div>
                      <div className="mt-1.5 h-1 w-full bg-[#D6D2C5]/60">
                        <div
                          className="h-full bg-[#65685F]/70 transition-all"
                          style={{ width: `${barPercent}%` }}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mt-0.5 text-[11px] text-[#65685F] tabular-nums">
                        {row.matchesPlayed} matches
                        {row.accuracy !== null ? ` · ${row.accuracy}% accuracy` : ""}
                      </div>
                      <div className="mt-1.5 h-1 w-full bg-[#D6D2C5]/60">
                        <div
                          className="h-full bg-[#185440] transition-all"
                          style={{ width: `${barPercent}%` }}
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  {row.status === "unranked" ? (
                    <>
                      <div className="text-xs font-semibold text-[#65685F]">—</div>
                      <div className="text-[10px] uppercase tracking-wider text-[#65685F]">
                        Unranked
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-bold text-[#20251F]">
                        {row.roundedRating}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-[#65685F]">
                        {row.status === "provisional" ? "Provisional" : "Qualified"}
                      </div>
                    </>
                  )}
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
                <div className="border-t border-[#D6D2C5]/70 bg-[#FCFAF4] px-3 py-3 text-xs text-[#65685F]">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider">Matches</div>
                      <div className="mt-0.5 font-semibold text-[#20251F]">
                        {row.matchesPlayed}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider">
                        W / L / D
                      </div>
                      <div className="mt-0.5 font-semibold text-[#20251F]">
                        {row.wins} / {row.losses} / {row.draws}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider">Win %</div>
                      <div className="mt-0.5 font-semibold text-[#20251F]">
                        {row.winPercentage !== null ? `${row.winPercentage}%` : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider">
                        Accuracy
                      </div>
                      <div className="mt-0.5 font-semibold text-[#20251F]">
                        {row.accuracy !== null ? `${row.accuracy}%` : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider">
                        Current Streak
                      </div>
                      <div className="mt-0.5 font-semibold text-[#20251F]">
                        {row.currentStreak}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider">
                        Best Streak
                      </div>
                      <div className="mt-0.5 font-semibold text-[#20251F]">
                        {row.bestStreak}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-[10px] uppercase tracking-wider">
                        Qualification Status
                      </div>
                      <div className="mt-0.5 font-semibold text-[#20251F]">
                        {row.status === "qualified"
                          ? `Qualified (${row.matchesPlayed}/${row.qualificationThreshold})`
                          : row.status === "provisional"
                            ? `Provisional (${row.matchesPlayed}/${row.qualificationThreshold} matches)`
                            : `Unranked (0/${row.qualificationThreshold} matches)`}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-[#D6D2C5]/70 pt-2">
                    <div className="text-[10px] uppercase tracking-wider">
                      Recent Outcomes
                    </div>
                    {row.recentOutcomes.length === 0 ? (
                      <p className="mt-1 text-[11px]">
                        No ranked matches recorded in this period yet.
                      </p>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 tabular-nums">
                        {row.recentOutcomes.map((o, idx) => {
                          const letter =
                            o.result === "win"
                              ? "W"
                              : o.result === "loss"
                                ? "L"
                                : "D";
                          return (
                            <span
                              key={`${o.completedAt}-${idx}`}
                              className={cn(
                                "inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] font-medium",
                                o.result === "win"
                                  ? "border-[#185440]/40 bg-[#185440]/10 text-[#185440]"
                                  : o.result === "loss"
                                    ? "border-[#AB422B]/40 bg-[#AB422B]/10 text-[#AB422B]"
                                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]",
                              )}
                            >
                              <span>{letter}</span>
                              <span className="text-[10px] opacity-80">
                                vs {o.opponentTeamCode}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[#D6D2C5]/70 pt-2.5">
                    <Link
                      href={`/teams/${teamId}/rivals`}
                      className="inline-flex items-center border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-1 text-[11px] font-medium text-[#20251F] hover:border-[#185440]"
                    >
                      Head to Head
                    </Link>
                    <Link
                      href={`/teams/${teamId}/fans`}
                      className="inline-flex items-center border border-[#185440] bg-[#F5F2E9] px-3 py-1 text-[11px] font-medium text-[#185440] hover:bg-[#185440] hover:text-[#FCFAF4]"
                    >
                      Top Fans
                    </Link>
                  </div>
                </div>
              )}
            </div>
          );
        })
        )}
      </div>
    </section>
  );
}
