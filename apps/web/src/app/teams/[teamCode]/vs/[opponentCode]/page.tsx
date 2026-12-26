"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, RefreshCw } from "lucide-react";
import {
  APP_NAME,
  SOCKET_EVENTS,
  type TeamHeadToHeadResponse,
  type TeamLeaderboardPeriodParam,
} from "@fanxi/shared";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { fetchTeamHeadToHead } from "@/services/rankings.service";
import { createSocketClient } from "@/services/socket.service";
import { cn } from "@/utils/cn";

const PERIOD_TABS: Array<{ label: string; value: TeamLeaderboardPeriodParam }> = [
  { label: "Season", value: "season" },
  { label: "This Week", value: "week" },
  { label: "All Time", value: "all-time" },
];

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function formatIstDateTime(iso: string): string {
  return `${IST_DATE_FORMATTER.format(new Date(iso))} IST`;
}

function HeadToHeadContent() {
  const params = useParams<{ teamCode: string; opponentCode: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const teamCode = String(params.teamCode ?? "").toLowerCase();
  const opponentCode = String(params.opponentCode ?? "").toLowerCase();

  const rawPeriod = searchParams.get("period");
  const initialPeriod: TeamLeaderboardPeriodParam =
    rawPeriod === "week" || rawPeriod === "all-time" ? rawPeriod : "season";

  const [period, setPeriod] =
    useState<TeamLeaderboardPeriodParam>(initialPeriod);
  const [data, setData] = useState<TeamHeadToHeadResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const teamMeta =
    IPL_TEAMS.find((t) => t.id === (teamCode as TeamId)) ?? IPL_TEAMS[0]!;
  const oppMeta =
    IPL_TEAMS.find((t) => t.id === (opponentCode as TeamId)) ?? IPL_TEAMS[1]!;

  const loadH2H = useCallback(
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
        const res = await fetchTeamHeadToHead(
          teamCode,
          opponentCode,
          targetPeriod,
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
            : "Unable to load head-to-head record.",
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [teamCode, opponentCode],
  );

  useEffect(() => {
    void loadH2H(period, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [period, loadH2H]);

  useEffect(() => {
    const scheduleRefresh = () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        void loadH2H(period, true);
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
  }, [period, loadH2H]);

  const handleSwapTeams = () => {
    router.push(`/teams/${opponentCode}/vs/${teamCode}?period=${period}`);
  };

  const handleChangeOpponent = (nextOpp: string) => {
    if (!nextOpp || nextOpp === teamCode) return;
    router.push(`/teams/${teamCode}/vs/${nextOpp}?period=${period}`);
  };

  const total = data?.totalEncounters ?? 0;
  const teamWins = data?.team.wins ?? 0;
  const oppWins = data?.opponent.wins ?? 0;
  const draws = data?.draws ?? 0;

  const teamPct = total > 0 ? (teamWins / total) * 100 : 0;
  const drawPct = total > 0 ? (draws / total) * 100 : 0;
  const oppPct = total > 0 ? (oppWins / total) * 100 : 0;

  const teamColor = data?.team.primaryColor ?? "#185440";
  const oppColor = data?.opponent.primaryColor ?? "#AB422B";

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto w-full max-w-[1440px] px-[3%] py-4 sm:px-[4%] sm:py-6 xl:px-[5%] space-y-4">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{APP_NAME}</span>
            </Link>
            <span className="text-[#D6D2C5]">/</span>
            <Link
              href={`/teams/${teamCode}/rivals`}
              className="text-[#65685F] hover:text-[#20251F]"
            >
              {teamMeta.shortName} Rivals
            </Link>
          </div>

          <span className="text-[#65685F]">Head to Head</span>
        </header>

        {/* VS Header */}
        <section className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-1 flex-col items-center text-center">
              <TeamLogo team={teamMeta} size="lg" fallbackMode="monogram" />
              <div className="mt-1.5 text-sm font-semibold text-[#20251F]">
                {teamMeta.shortName}
              </div>
              <div className="text-[11px] text-[#65685F]">{teamMeta.fullName}</div>
            </div>

            <div className="flex flex-col items-center px-2">
              <span className="font-editorial text-2xl font-bold tracking-wide text-[#20251F]">
                VS
              </span>
              <button
                type="button"
                onClick={handleSwapTeams}
                className="mt-1.5 inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-0.5 text-[11px] text-[#65685F] hover:border-[#185440] hover:text-[#20251F]"
                title="Swap teams"
              >
                <ArrowLeftRight className="h-3 w-3" />
                Swap
              </button>
            </div>

            <div className="flex flex-1 flex-col items-center text-center">
              <TeamLogo team={oppMeta} size="lg" fallbackMode="monogram" />
              <div className="mt-1.5 text-sm font-semibold text-[#20251F]">
                {oppMeta.shortName}
              </div>
              <div className="text-[11px] text-[#65685F]">{oppMeta.fullName}</div>
            </div>
          </div>

          {/* Controls: Opponent Selector + Period Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D6D2C5]/70 pt-3 text-xs">
            <label className="flex items-center gap-2 text-[#65685F]">
              <span>Opponent:</span>
              <select
                value={opponentCode}
                onChange={(e) => handleChangeOpponent(e.target.value)}
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-1 text-xs font-medium text-[#20251F]"
              >
                {IPL_TEAMS.filter((t) => t.id !== teamCode).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortName} — {t.fullName}
                  </option>
                ))}
              </select>
            </label>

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
          </div>

          {/* Combined Wins / Draws Bar */}
          {total > 0 && (
            <div className="space-y-1.5 pt-1 tabular-nums">
              <div className="flex justify-between text-xs font-medium">
                <span>
                  {teamMeta.shortName}: {teamWins}W
                </span>
                <span className="text-[#65685F]">Draws: {draws}</span>
                <span>
                  {oppMeta.shortName}: {oppWins}W
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden border border-[#D6D2C5]/70 bg-[#F5F2E9]">
                <div
                  style={{ width: `${teamPct}%`, backgroundColor: teamColor }}
                />
                {drawPct > 0 && (
                  <div
                    style={{ width: `${drawPct}%`, backgroundColor: "#D6D2C5" }}
                  />
                )}
                <div
                  style={{ width: `${oppPct}%`, backgroundColor: oppColor }}
                />
              </div>
            </div>
          )}
        </section>

        {error && !data && (
          <div className="flex items-center justify-between border border-[#AB422B]/50 bg-[#FCFAF4] px-3 py-2.5 text-xs text-[#AB422B]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadH2H(period, false)}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1 font-medium text-[#20251F]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {loading && !data ? (
          <div className="py-8 text-center text-xs text-[#65685F]">
            Loading head-to-head statistics…
          </div>
        ) : data && data.totalEncounters === 0 ? (
          <section className="border border-[#D6D2C5] bg-[#FCFAF4] p-6 text-center space-y-1.5">
            <p className="text-sm font-medium text-[#20251F]">
              These teams haven&apos;t faced each other yet.
            </p>
            <p className="text-xs text-[#65685F]">
              No eligible ranked matches recorded for {data.displayName}.
            </p>
          </section>
        ) : data ? (
          <>
            {/* Side-by-Side Comparison */}
            <section className="border border-[#D6D2C5] bg-[#FCFAF4]">
              <div className="border-b border-[#D6D2C5] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#65685F]">
                Head-to-Head Comparison ({data.totalEncounters}{" "}
                {data.totalEncounters === 1 ? "Encounter" : "Encounters"})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]">
                      <th className="px-3 py-2 text-left font-semibold">Metric</th>
                      <th className="px-3 py-2 text-right font-semibold">
                        {data.team.shortName}
                      </th>
                      <th className="px-3 py-2 text-right font-semibold">
                        {data.opponent.shortName}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6D2C5]/70">
                    <CompareRow label="Wins" a={data.team.wins} b={data.opponent.wins} />
                    <CompareRow label="Losses" a={data.team.losses} b={data.opponent.losses} />
                    <CompareRow label="Draws" a={data.draws} b={data.draws} />
                    <CompareRow
                      label="Win %"
                      a={data.team.winPercentage !== null ? `${data.team.winPercentage}%` : "—"}
                      b={
                        data.opponent.winPercentage !== null
                          ? `${data.opponent.winPercentage}%`
                          : "—"
                      }
                    />
                    <CompareRow
                      label="Knowledge Accuracy"
                      a={data.team.accuracy !== null ? `${data.team.accuracy}%` : "—"}
                      b={
                        data.opponent.accuracy !== null
                          ? `${data.opponent.accuracy}%`
                          : "—"
                      }
                    />
                    <CompareRow
                      label="Highest Normal Score"
                      a={data.team.highestScore ?? "—"}
                      b={data.opponent.highestScore ?? "—"}
                    />
                    <CompareRow
                      label="Average Normal Score"
                      a={data.team.averageScore ?? "—"}
                      b={data.opponent.averageScore ?? "—"}
                    />
                    <CompareRow
                      label="Super Over Wins"
                      a={data.team.superOverWins}
                      b={data.opponent.superOverWins}
                    />
                    <CompareRow
                      label="Current Streak"
                      a={data.team.currentStreak}
                      b={data.opponent.currentStreak}
                    />
                    <CompareRow
                      label="Best Streak"
                      a={data.team.bestStreak}
                      b={data.opponent.bestStreak}
                    />
                  </tbody>
                </table>
              </div>
            </section>

            {/* Category Breakdown */}
            {data.categoryBreakdown.length > 0 && (
              <section className="border border-[#D6D2C5] bg-[#FCFAF4]">
                <div className="border-b border-[#D6D2C5] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#65685F]">
                  Category Breakdown
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]">
                        <th className="px-3 py-2 text-left font-semibold">Category</th>
                        <th className="px-3 py-2 text-right font-semibold">Matches</th>
                        <th className="px-3 py-2 text-right font-semibold">
                          {data.team.shortName} W
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          {data.opponent.shortName} W
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">Draws</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D6D2C5]/70">
                      {data.categoryBreakdown.map((cat) => (
                        <tr key={cat.category}>
                          <td className="px-3 py-1.5 font-medium text-[#20251F]">
                            {cat.category}
                          </td>
                          <td className="px-3 py-1.5 text-right text-[#65685F]">
                            {cat.matches}
                          </td>
                          <td className="px-3 py-1.5 text-right font-medium text-[#185440]">
                            {cat.teamWins}
                          </td>
                          <td className="px-3 py-1.5 text-right font-medium text-[#AB422B]">
                            {cat.opponentWins}
                          </td>
                          <td className="px-3 py-1.5 text-right text-[#65685F]">
                            {cat.draws}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Recent 10 Encounters */}
            <section className="border border-[#D6D2C5] bg-[#FCFAF4]">
              <div className="border-b border-[#D6D2C5] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#65685F]">
                Recent Encounters
              </div>
              <div className="divide-y divide-[#D6D2C5]/70">
                {data.recentEncounters.map((enc) => (
                  <div
                    key={enc.matchId}
                    className="px-4 py-3 text-xs space-y-1 tabular-nums"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#65685F]">
                      <span>{formatIstDateTime(enc.completedAt)}</span>
                      <span>
                        {enc.category} · {enc.difficultyMode}
                        {enc.isSuperOver ? " · Super Over" : ""}
                        {enc.isForfeit ? " · Forfeit" : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium text-[#20251F]">
                        {enc.headline}
                      </span>
                      <span className="text-[#65685F]">
                        {data.team.shortName} {enc.teamScore ?? "—"} ·{" "}
                        {data.opponent.shortName} {enc.opponentScore ?? "—"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}

function CompareRow({
  label,
  a,
  b,
}: {
  label: string;
  a: string | number;
  b: string | number;
}) {
  return (
    <tr>
      <td className="px-3 py-1.5 text-[#65685F]">{label}</td>
      <td className="px-3 py-1.5 text-right font-medium text-[#20251F]">{a}</td>
      <td className="px-3 py-1.5 text-right font-medium text-[#20251F]">{b}</td>
    </tr>
  );
}

export default function TeamHeadToHeadPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F2E9] text-[#20251F] px-4 py-8 text-center text-xs text-[#65685F]">
          Loading head-to-head record…
        </div>
      }
    >
      <HeadToHeadContent />
    </Suspense>
  );
}
