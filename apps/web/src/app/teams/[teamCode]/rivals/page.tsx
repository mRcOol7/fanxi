"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronRight, RefreshCw } from "lucide-react";
import {
  APP_NAME,
  SOCKET_EVENTS,
  type TeamLeaderboardPeriodParam,
  type TeamRivalsListResponse,
} from "@fanxi/shared";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { fetchTeamRivalsList } from "@/services/rankings.service";
import { createSocketClient } from "@/services/socket.service";
import { cn } from "@/utils/cn";

const PERIOD_TABS: Array<{ label: string; value: TeamLeaderboardPeriodParam }> = [
  { label: "Season", value: "season" },
  { label: "This Week", value: "week" },
  { label: "All Time", value: "all-time" },
];

export default function TeamRivalsPage() {
  const params = useParams<{ teamCode: string }>();
  const teamCode = String(params.teamCode ?? "").toLowerCase();

  const [period, setPeriod] = useState<TeamLeaderboardPeriodParam>("season");
  const [data, setData] = useState<TeamRivalsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const teamMeta = IPL_TEAMS.find((t) => t.id === (teamCode as TeamId)) ?? null;

  const loadRivals = useCallback(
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
        const res = await fetchTeamRivalsList(
          teamCode,
          targetPeriod,
          controller.signal,
        );
        if (seq !== requestSeqRef.current) return;
        setData(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (seq !== requestSeqRef.current) return;
        setError(
          err instanceof Error ? err.message : "Unable to load team rivals.",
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
    void loadRivals(period, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [period, loadRivals]);

  useEffect(() => {
    const scheduleRefresh = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        void loadRivals(period, true);
      }, 400);
    };

    const socket = createSocketClient();
    socket.on(SOCKET_EVENTS.TEAM_LEADERBOARD_UPDATED, scheduleRefresh);
    socket.on("connect", scheduleRefresh);

    const handleFocus = () => scheduleRefresh();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") scheduleRefresh();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      socket.off(SOCKET_EVENTS.TEAM_LEADERBOARD_UPDATED, scheduleRefresh);
      socket.off("connect", scheduleRefresh);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      socket.disconnect();
    };
  }, [period, loadRivals]);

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
          <span className="text-[#65685F]">Head to Head</span>
        </header>

        <section className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6D2C5] pb-4">
          <div className="flex items-center gap-3">
            {teamMeta && (
              <TeamLogo
                team={teamMeta}
                size="lg"
                fallbackMode="monogram"
                className="shrink-0"
              />
            )}
            <div>
              <h1 className="font-editorial text-xl font-semibold text-[#20251F] sm:text-2xl">
                {data?.team.fullName ?? teamMeta?.fullName ?? teamCode.toUpperCase()} — Rivals
              </h1>
              <p className="mt-0.5 text-xs text-[#65685F]">
                {data?.displayName ?? "Season"} · Eligible ranked head-to-head records
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Rivalry Period"
            className="inline-flex border-b border-[#D6D2C5] text-xs"
          >
            {PERIOD_TABS.map((tab) => {
              const active = tab.value === period;
              return (
                <button
                  key={tab.value}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setPeriod(tab.value)}
                  className={cn(
                    "px-2.5 py-1.5 -mb-px border-b-2 transition-colors",
                    active
                      ? "border-[#185440] font-semibold text-[#20251F]"
                      : "border-transparent text-[#65685F] hover:text-[#20251F]",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        {error && !data && (
          <div className="flex items-center justify-between border border-[#AB422B]/50 bg-[#FCFAF4] px-3 py-2.5 text-xs text-[#AB422B]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadRivals(period, false)}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1 font-medium text-[#20251F]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        <section
          aria-label="All Opponents"
          className="border-y border-[#D6D2C5] divide-y divide-[#D6D2C5]"
        >
          {loading && !data ? (
            <div className="py-8 text-center text-xs text-[#65685F]">
              Loading rivalry records…
            </div>
          ) : (
            data?.rivals.map((rival) => {
              const oppMeta =
                IPL_TEAMS.find((t) => t.id === (rival.opponentCode as TeamId)) ??
                IPL_TEAMS[0]!;
              const winPct =
                rival.matchesPlayed > 0
                  ? Math.round((rival.wins / rival.matchesPlayed) * 100)
                  : 0;
              const drawPct =
                rival.matchesPlayed > 0
                  ? Math.round((rival.draws / rival.matchesPlayed) * 100)
                  : 0;

              return (
                <Link
                  key={rival.opponentCode}
                  href={`/teams/${teamCode}/vs/${rival.opponentCode}?period=${period}`}
                  className="flex items-center gap-3 px-2.5 py-3 hover:bg-[#FCFAF4] transition-colors"
                >
                  <TeamLogo
                    team={oppMeta}
                    size="md"
                    fallbackMode="monogram"
                    className="shrink-0"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[#20251F]">
                        {rival.opponentFullName}
                      </span>
                      <span className="shrink-0 text-xs text-[#65685F] tabular-nums">
                        {rival.matchesPlayed}{" "}
                        {rival.matchesPlayed === 1 ? "match" : "matches"}
                      </span>
                    </div>

                    {rival.matchesPlayed === 0 ? (
                      <div className="mt-0.5 text-[11px] text-[#65685F]">
                        No ranked encounters yet
                      </div>
                    ) : (
                      <>
                        <div className="mt-0.5 text-[11px] text-[#65685F] tabular-nums">
                          {rival.wins}W · {rival.losses}L · {rival.draws}D
                        </div>
                        <div className="mt-1.5 flex h-1.5 w-full overflow-hidden bg-[#AB422B]/30">
                          <div
                            className="h-full bg-[#185440]"
                            style={{ width: `${winPct}%` }}
                          />
                          {drawPct > 0 && (
                            <div
                              className="h-full bg-[#D6D2C5]"
                              style={{ width: `${drawPct}%` }}
                            />
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <ChevronRight className="h-4 w-4 shrink-0 text-[#65685F]" />
                </Link>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
