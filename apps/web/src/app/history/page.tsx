"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import {
  APP_NAME,
  QUIZ_CATEGORIES,
  type HistoryMatchTypeFilter,
  type HistoryOutcomeFilter,
  type PlayerAnalyticsResponse,
  type PlayerMatchHistoryResponse,
  type RatingChartRange,
} from "@fanxi/shared";
import { RatingProgressionChart } from "@/components/RatingProgressionChart";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import {
  fetchPlayerAnalytics,
  fetchPlayerHistory,
  initAnonymousSession,
} from "@/services/player.service";
import { cn } from "@/utils/cn";

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function formatIst(iso: string): string {
  return `${IST_DATE_FORMATTER.format(new Date(iso))} IST`;
}

export default function PersonalHistoryPage() {
  const [sessionReady, setSessionReady] = useState(false);

  // Analytics & Chart state
  const [analyticsCat, setAnalyticsCat] = useState<string>("Mixed");
  const [chartRange, setChartRange] = useState<RatingChartRange>("25");
  const [analytics, setAnalytics] = useState<PlayerAnalyticsResponse | null>(
    null,
  );
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // Match history & filter state
  const [matchTypeFilter, setMatchTypeFilter] =
    useState<HistoryMatchTypeFilter>("all");
  const [outcomeFilter, setOutcomeFilter] =
    useState<HistoryOutcomeFilter>("all");
  const [historyCatFilter, setHistoryCatFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<PlayerMatchHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void initAnonymousSession()
      .then((sess) => {
        if (!active) return;
        if (sess.preferences?.category) {
          setAnalyticsCat(sess.preferences.category);
        }
        setSessionReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load your session.",
        );
        setSessionReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadAnalytics = useCallback(async () => {
    if (!sessionReady) return;
    setAnalyticsLoading(true);
    try {
      const res = await fetchPlayerAnalytics({
        category: analyticsCat,
        range: chartRange,
      });
      setAnalytics(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load analytics.",
      );
    } finally {
      setAnalyticsLoading(false);
    }
  }, [sessionReady, analyticsCat, chartRange]);

  const loadHistory = useCallback(async () => {
    if (!sessionReady) return;
    setHistoryLoading(true);
    setError(null);
    try {
      const res = await fetchPlayerHistory({
        page,
        limit: 20,
        matchType: matchTypeFilter,
        outcome: outcomeFilter,
        category: historyCatFilter,
      });
      setHistory(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load match history.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [sessionReady, page, matchTypeFilter, outcomeFilter, historyCatFilter]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto w-full max-w-[1440px] px-[3%] py-4 sm:px-[4%] sm:py-6 xl:px-[5%] space-y-6">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{APP_NAME}</span>
          </Link>
          <span className="text-[#65685F]">Match History &amp; Analytics</span>
        </header>

        <section className="border-b border-[#D6D2C5] pb-4">
          <h1 className="font-editorial text-2xl font-semibold text-[#20251F]">
            Personal Match History &amp; Analytics
          </h1>
          <p className="mt-1 text-xs text-[#65685F]">
            Your private match archive, rating progression, and career cricket statistics in this browser.
          </p>
        </section>

        {error && (
          <div className="flex items-center justify-between border border-[#AB422B]/50 bg-[#FCFAF4] px-3 py-2.5 text-xs text-[#AB422B]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => {
                void loadAnalytics();
                void loadHistory();
              }}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1 font-medium text-[#20251F]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {/* 1. Rating Progression & Category Analytics */}
        <section className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D2C5]/70 pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#65685F]">
              Rating Progression &amp; Ranked Summary
            </h2>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={analyticsCat}
                onChange={(e) => setAnalyticsCat(e.target.value)}
                aria-label="Analytics Category"
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-1 text-xs font-medium text-[#20251F]"
              >
                {QUIZ_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <div className="inline-flex border border-[#D6D2C5] bg-[#F5F2E9]">
                {(["10", "25", "50", "all"] as RatingChartRange[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setChartRange(r)}
                    className={cn(
                      "px-2 py-1 text-[11px] uppercase",
                      chartRange === r
                        ? "bg-[#185440] font-semibold text-[#FCFAF4]"
                        : "text-[#65685F] hover:text-[#20251F]",
                    )}
                  >
                    {r === "all" ? "All" : r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {analyticsLoading && !analytics ? (
            <div className="py-6 text-center text-xs text-[#65685F]">
              Loading analytics…
            </div>
          ) : analytics ? (
            <>
              <RatingProgressionChart
                points={analytics.ratingProgression}
                category={analytics.category}
              />

              <div className="grid grid-cols-2 gap-3 border-t border-[#D6D2C5]/70 pt-3 sm:grid-cols-4 text-xs tabular-nums">
                <StatBox
                  label="Current Rating"
                  value={`${analytics.rankedSummary.rating} (${analytics.rankedSummary.level})`}
                />
                <StatBox
                  label="Highest Rating"
                  value={String(analytics.rankedSummary.highestRating)}
                />
                <StatBox
                  label="Ranked Record"
                  value={`${analytics.rankedSummary.matchesPlayed} (${analytics.rankedSummary.wins}W ${analytics.rankedSummary.losses}L ${analytics.rankedSummary.draws}D)`}
                />
                <StatBox
                  label="Win % · Accuracy"
                  value={`${
                    analytics.rankedSummary.winPercentage !== null
                      ? `${analytics.rankedSummary.winPercentage}%`
                      : "—"
                  } · ${
                    analytics.rankedSummary.accuracy !== null
                      ? `${analytics.rankedSummary.accuracy}%`
                      : "—"
                  }`}
                />
                <StatBox
                  label="Current Streak"
                  value={String(analytics.rankedSummary.currentStreak)}
                />
                <StatBox
                  label="Best Streak"
                  value={String(analytics.rankedSummary.bestStreak)}
                />
                <StatBox
                  label="High · Avg Score"
                  value={`${
                    analytics.cricketSummary.highestInningsScore ?? "—"
                  } · ${analytics.cricketSummary.averageRunsScored ?? "—"}`}
                />
                <StatBox
                  label="4s · 6s · Wkts"
                  value={`${analytics.cricketSummary.totalFours} · ${analytics.cricketSummary.totalSixes} · ${analytics.cricketSummary.totalWicketsTaken}`}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-[#D6D2C5]/70 pt-3 sm:grid-cols-2 text-xs tabular-nums">
                <div className="border border-[#D6D2C5]/70 bg-[#F5F2E9]/50 p-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
                    Batting Career ({analytics.cricketSummary.totalMatches} matches)
                  </div>
                  <div className="mt-1 text-[#20251F]">
                    {analytics.cricketSummary.batting.runs} runs (
                    {analytics.cricketSummary.batting.ballsFaced} balls) · SR{" "}
                    {analytics.cricketSummary.batting.strikeRate ?? "—"}
                  </div>
                </div>
                <div className="border border-[#D6D2C5]/70 bg-[#F5F2E9]/50 p-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
                    Bowling Career
                  </div>
                  <div className="mt-1 text-[#20251F]">
                    {analytics.cricketSummary.bowling.wicketsTaken} wickets (
                    {analytics.cricketSummary.bowling.ballsBowled} balls,{" "}
                    {analytics.cricketSummary.bowling.runsConceded} runs) · Econ{" "}
                    {analytics.cricketSummary.bowling.economy ?? "—"}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </section>

        {/* 2. Category & Opponent Breakdown */}
        {analytics &&
          (analytics.byCategory.length > 0 ||
            analytics.byOpponentTeam.length > 0) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {analytics.byCategory.length > 0 && (
                <section className="border border-[#D6D2C5] bg-[#FCFAF4]">
                  <div className="border-b border-[#D6D2C5] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
                    By Category
                  </div>
                  <div className="divide-y divide-[#D6D2C5]/70 text-xs tabular-nums">
                    {analytics.byCategory.map((c) => (
                      <div
                        key={c.category}
                        className="flex items-center justify-between px-3 py-2"
                      >
                        <span className="font-medium text-[#20251F]">
                          {c.category}
                        </span>
                        <span className="text-[#65685F]">
                          {c.wins}W {c.losses}L {c.draws}D
                          {c.accuracy !== null ? ` · ${c.accuracy}%` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {analytics.byOpponentTeam.length > 0 && (
                <section className="border border-[#D6D2C5] bg-[#FCFAF4]">
                  <div className="border-b border-[#D6D2C5] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
                    By Opponent Franchise
                  </div>
                  <div className="divide-y divide-[#D6D2C5]/70 text-xs tabular-nums">
                    {analytics.byOpponentTeam.map((o) => (
                      <div
                        key={o.opponentTeamCode}
                        className="flex items-center justify-between px-3 py-2"
                      >
                        <span className="font-medium text-[#20251F]">
                          vs {o.opponentTeamCode}
                        </span>
                        <span className="text-[#65685F]">
                          {o.wins}W {o.losses}L {o.draws}D
                          {o.winPercentage !== null
                            ? ` · ${o.winPercentage}%`
                            : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

        {/* 3. Match History List + Filters */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-lg font-semibold text-[#20251F]">
              Match Archive
            </h2>
            {history && (
              <span className="text-xs text-[#65685F] tabular-nums">
                {history.totalMatches}{" "}
                {history.totalMatches === 1 ? "match" : "matches"}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={matchTypeFilter}
              onChange={(e) => {
                setMatchTypeFilter(e.target.value as HistoryMatchTypeFilter);
                setPage(1);
              }}
              aria-label="Filter by match type"
              className="border border-[#D6D2C5] bg-[#FCFAF4] px-2.5 py-1.5 text-[#20251F]"
            >
              <option value="all">All Matches</option>
              <option value="ranked">Ranked</option>
              <option value="friendly">Friendly</option>
              <option value="rematch">Rematches</option>
            </select>

            <select
              value={outcomeFilter}
              onChange={(e) => {
                setOutcomeFilter(e.target.value as HistoryOutcomeFilter);
                setPage(1);
              }}
              aria-label="Filter by outcome"
              className="border border-[#D6D2C5] bg-[#FCFAF4] px-2.5 py-1.5 text-[#20251F]"
            >
              <option value="all">All Outcomes</option>
              <option value="win">Wins</option>
              <option value="loss">Losses</option>
              <option value="draw">Draws</option>
            </select>

            <select
              value={historyCatFilter}
              onChange={(e) => {
                setHistoryCatFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="border border-[#D6D2C5] bg-[#FCFAF4] px-2.5 py-1.5 text-[#20251F]"
            >
              <option value="all">All Categories</option>
              {QUIZ_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="border-y border-[#D6D2C5] divide-y divide-[#D6D2C5]">
            {historyLoading && !history ? (
              <div className="py-8 text-center text-xs text-[#65685F]">
                Loading match history…
              </div>
            ) : !history || history.items.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#65685F]">
                No completed matches match these filters yet.
              </div>
            ) : (
              history.items.map((item) => {
                const oppMeta =
                  IPL_TEAMS.find(
                    (t) => t.id === (item.opponentTeamCode.toLowerCase() as TeamId),
                  ) ?? IPL_TEAMS[0]!;
                const outcomeBadge =
                  item.outcome === "victory"
                    ? "Victory"
                    : item.outcome === "defeat"
                      ? "Defeat"
                      : "Draw";
                const outcomeColor =
                  item.outcome === "victory"
                    ? "text-[#185440]"
                    : item.outcome === "defeat"
                      ? "text-[#AB422B]"
                      : "text-[#65685F]";
                const typeLabel =
                  item.matchType === "ranked"
                    ? "Ranked"
                    : item.matchType === "friendly"
                      ? "Friendly"
                      : "Rematch";

                return (
                  <Link
                    key={item.matchId}
                    href={`/history/${item.matchId}`}
                    className="flex items-center justify-between gap-3 px-2.5 py-3 hover:bg-[#FCFAF4] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <TeamLogo
                        team={oppMeta}
                        size="md"
                        fallbackMode="monogram"
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2 text-xs">
                          <span className={cn("font-semibold", outcomeColor)}>
                            {outcomeBadge}
                          </span>
                          <span className="font-medium text-[#20251F]">
                            {item.yourTeamCode} vs {item.opponentTeamCode}
                          </span>
                          <span className="text-[11px] text-[#65685F]">
                            {typeLabel} · {item.category} · {item.difficultyMode}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#65685F]">
                          {item.headline}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#65685F] tabular-nums">
                          {formatIst(item.completedAt)}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right text-xs tabular-nums">
                      <div className="font-semibold text-[#20251F]">
                        {item.yourScore ?? "—"} · {item.opponentScore ?? "—"}
                      </div>
                      {item.ratingChange ? (
                        <div
                          className={cn(
                            "text-[11px] font-semibold",
                            item.ratingChange.delta > 0
                              ? "text-[#185440]"
                              : item.ratingChange.delta < 0
                                ? "text-[#AB422B]"
                                : "text-[#65685F]",
                          )}
                        >
                          {item.ratingChange.delta > 0
                            ? `+${item.ratingChange.delta}`
                            : item.ratingChange.delta}{" "}
                          ({item.ratingChange.newRating})
                        </div>
                      ) : (
                        <div className="text-[10px] text-[#65685F]">
                          Unranked
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })
            )}
          </div>

          {/* Pagination */}
          {history && history.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs tabular-nums">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="text-[#65685F]">
                Page {history.page} of {history.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= history.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-1 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-[#65685F]">
        {label}
      </div>
      <div className="mt-0.5 font-semibold text-[#20251F]">{value}</div>
    </div>
  );
}
