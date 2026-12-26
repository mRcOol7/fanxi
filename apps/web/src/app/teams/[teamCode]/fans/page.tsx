"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import {
  APP_NAME,
  QUIZ_CATEGORIES,
  SOCKET_EVENTS,
  type TeamFanLeaderboardResponse,
} from "@fanxi/shared";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { fetchTeamFanLeaderboard } from "@/services/rankings.service";
import { createSocketClient } from "@/services/socket.service";
import { cn } from "@/utils/cn";

function TeamFansLeaderboardContent() {
  const params = useParams<{ teamCode: string }>();
  const searchParams = useSearchParams();
  const teamCode = String(params.teamCode ?? "").toLowerCase();

  const initialCatParam = searchParams.get("category") ?? "Mixed";
  const matchedInitialCat =
    QUIZ_CATEGORIES.find(
      (c) => c.toLowerCase() === initialCatParam.toLowerCase(),
    ) ?? "Mixed";

  const [category, setCategory] = useState<string>(matchedInitialCat);
  const [data, setData] = useState<TeamFanLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const teamMeta =
    IPL_TEAMS.find((t) => t.id === (teamCode as TeamId)) ?? null;

  const loadFans = useCallback(
    async (targetCategory: string, isBackground = false) => {
      const seq = ++requestSeqRef.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!isBackground) {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchTeamFanLeaderboard(
          teamCode,
          targetCategory,
          controller.signal,
        );
        if (seq !== requestSeqRef.current) return;
        setData(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (seq !== requestSeqRef.current) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load fan leaderboard.",
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [teamCode],
  );

  useEffect(() => {
    void loadFans(category, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [category, loadFans]);

  useEffect(() => {
    const scheduleRefresh = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        void loadFans(category, true);
      }, 400);
    };

    const socket = createSocketClient();
    const handleFanUpdate = (payload: {
      category?: string;
      teamCodes?: string[];
    }) => {
      const matchesTeam =
        !payload.teamCodes ||
        payload.teamCodes.length === 0 ||
        payload.teamCodes.includes(teamCode);
      const matchesCategory =
        !payload.category ||
        payload.category.toLowerCase() === category.toLowerCase();
      if (matchesTeam && matchesCategory) {
        scheduleRefresh();
      }
    };

    socket.on(SOCKET_EVENTS.FAN_LEADERBOARD_UPDATED, handleFanUpdate);
    socket.on("connect", scheduleRefresh);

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
      socket.off(SOCKET_EVENTS.FAN_LEADERBOARD_UPDATED, handleFanUpdate);
      socket.off("connect", scheduleRefresh);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      socket.disconnect();
    };
  }, [teamCode, category, loadFans]);

  const viewer = data?.viewer ?? null;

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto w-full max-w-[1440px] px-[3%] py-4 sm:px-[4%] sm:py-6 xl:px-[5%] space-y-4">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{APP_NAME}</span>
          </Link>

          <span className="text-[#65685F]">Top Fans</span>
        </header>

        {/* Team Header */}
        <section className="flex items-center gap-3.5 border-b border-[#D6D2C5] pb-4">
          {teamMeta && (
            <TeamLogo
              team={teamMeta}
              size="lg"
              fallbackMode="monogram"
              className="shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-editorial text-xl font-semibold text-[#20251F] sm:text-2xl">
              {data?.team.fullName ?? teamMeta?.fullName ?? teamCode.toUpperCase()} — Top Fans
            </h1>
            <p className="mt-1 text-xs text-[#65685F]">
              Minimum {data?.minMatchesRequired ?? 10} completed ranked matches in{" "}
              <strong className="text-[#20251F]">{category}</strong> to qualify. Standard and
              Advanced share the same category rating.
            </p>
            <p className="mt-0.5 text-[11px] text-[#65685F] tabular-nums">
              {data
                ? `${data.totalQualifiedFans} qualified ${data.totalQualifiedFans === 1 ? "fan" : "fans"}`
                : loading
                  ? "Loading standings…"
                  : ""}
            </p>
          </div>
        </section>

        {/* Category Selector */}
        <section aria-label="Quiz Category" className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
            Category
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUIZ_CATEGORIES.map((cat) => {
              const active = cat === category;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "border px-2.5 py-1 text-xs transition-colors",
                    active
                      ? "border-[#185440] bg-[#185440] font-medium text-[#FCFAF4]"
                      : "border-[#D6D2C5] bg-[#FCFAF4] text-[#20251F] hover:border-[#185440]",
                  )}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </section>

        {/* Viewer Position / Qualification Card */}
        {viewer && (
          <section className="border border-[#D6D2C5] bg-[#FCFAF4] p-3.5 text-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="font-semibold text-[#20251F] tabular-nums">
                {viewer.fanLabel}{" "}
                <span className="ml-1 text-[10px] uppercase tracking-wider text-[#185440]">
                  You
                </span>
              </div>
              <div className="text-[#65685F] tabular-nums">
                {category} Rating:{" "}
                <strong className="text-[#20251F]">{viewer.rating}</strong> ({viewer.level})
              </div>
            </div>

            {!viewer.isMemberOfTeam ? (
              <p className="mt-1.5 text-[#65685F]">
                You currently represent another franchise. Switch to{" "}
                <strong className="text-[#20251F]">
                  {data?.team.shortName ?? teamCode.toUpperCase()}
                </strong>{" "}
                on the homepage to appear on this leaderboard.
              </p>
            ) : !viewer.qualified ? (
              <p className="mt-1.5 text-[#65685F] tabular-nums">
                Play{" "}
                <strong className="text-[#20251F]">
                  {viewer.matchesRemaining} more ranked{" "}
                  {viewer.matchesRemaining === 1 ? "match" : "matches"}
                </strong>{" "}
                in {category} to qualify ({viewer.matchesPlayed}/
                {data?.minMatchesRequired ?? 10} completed).
              </p>
            ) : !viewer.inTop100 && viewer.rank !== null ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#D6D2C5]/70 pt-2 tabular-nums">
                <span className="font-semibold text-[#185440]">
                  Your Rank: #{viewer.rank}
                </span>
                <span className="text-[#65685F]">
                  {viewer.matchesPlayed} matches ·{" "}
                  {viewer.accuracy !== null ? `${viewer.accuracy}% accuracy` : "—% accuracy"}
                </span>
              </div>
            ) : (
              <p className="mt-1.5 text-[#185440] tabular-nums">
                Ranked #{viewer.rank} in {category} ({viewer.matchesPlayed} matches ·{" "}
                {viewer.accuracy !== null ? `${viewer.accuracy}% accuracy` : "—% accuracy"}).
              </p>
            )}
          </section>
        )}

        {/* Error State */}
        {error && !data && (
          <div className="flex items-center justify-between border border-[#AB422B]/50 bg-[#FCFAF4] px-3 py-2.5 text-xs text-[#AB422B]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadFans(category, false)}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1 font-medium text-[#20251F]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {/* Fan Leaderboard Table */}
        <section
          aria-label="Top Qualified Fans"
          className="border-y border-[#D6D2C5] divide-y divide-[#D6D2C5]"
        >
          {loading && !data ? (
            <div className="py-8 text-center text-xs text-[#65685F]">
              Loading top fans…
            </div>
          ) : data && data.fans.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#65685F]">
              No fans have qualified yet.
            </div>
          ) : (
            data?.fans.map((entry) => (
              <div
                key={entry.fanNumber}
                className={cn(
                  "flex items-center gap-3 px-2.5 py-2.5 text-xs tabular-nums",
                  entry.isYou
                    ? "border-l-2 border-l-[#185440] bg-[#FCFAF4]"
                    : "bg-transparent",
                )}
              >
                <span className="w-7 shrink-0 text-center font-semibold text-[#65685F]">
                  #{entry.rank}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-medium text-[#20251F]">
                      {entry.fanLabel}
                    </span>
                    {entry.isYou && (
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
                        You
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#65685F]">
                    {entry.matchesPlayed} matches · {entry.wins}W {entry.losses}L{" "}
                    {entry.draws}D
                    {entry.accuracy !== null ? ` · ${entry.accuracy}% accuracy` : ""}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-sm font-bold text-[#20251F]">
                    {entry.rating}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-[#65685F]">
                    {entry.level}
                  </div>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}

export default function TeamFansLeaderboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F2E9] text-[#20251F] px-4 py-8 text-center text-xs text-[#65685F]">
          Loading top fans…
        </div>
      }
    >
      <TeamFansLeaderboardContent />
    </Suspense>
  );
}
