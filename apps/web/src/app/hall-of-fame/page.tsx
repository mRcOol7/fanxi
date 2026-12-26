"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { APP_NAME, type HallOfFameResponse } from "@fanxi/shared";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { fetchHallOfFame } from "@/services/rankings.service";

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return "Ending soon";
  const totalMinutes = Math.floor(remainingMs / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}

export default function HallOfFamePage() {
  const [data, setData] = useState<HallOfFameResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchHallOfFame();
      setData(res);
      setClockOffsetMs(res.currentSeason.serverNowMs - Date.now());
      setNowMs(Date.now());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Hall of Fame.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const remainingMs = data
    ? data.currentSeason.endsAtMs - (nowMs + clockOffsetMs)
    : 0;

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto w-full max-w-[1440px] px-[3%] py-4 sm:px-[4%] sm:py-6 xl:px-[5%] space-y-5">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{APP_NAME}</span>
          </Link>
          <span className="text-[#65685F]">Hall of Fame</span>
        </header>

        <section className="border-b border-[#D6D2C5] pb-4">
          <h1 className="font-editorial text-2xl font-semibold text-[#20251F]">
            Hall of Fame &amp; Historical Seasons
          </h1>
          <p className="mt-1 text-xs text-[#65685F]">
            Monthly IPL franchise champions decided in Asia/Kolkata time. Only qualified teams
            are eligible for championship honours.
          </p>
        </section>

        {error && !data && (
          <div className="flex items-center justify-between border border-[#AB422B]/50 bg-[#FCFAF4] px-3 py-2.5 text-xs text-[#AB422B]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1 font-medium text-[#20251F]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {loading && !data ? (
          <div className="py-8 text-center text-xs text-[#65685F]">
            Loading Hall of Fame…
          </div>
        ) : data && data.seasons.length === 0 ? (
          <section className="border border-[#D6D2C5] bg-[#FCFAF4] p-6 text-center space-y-2.5">
            <p className="font-editorial text-lg font-medium text-[#20251F]">
              The first FanXI champion will be decided at the end of this season.
            </p>
            <p className="text-xs text-[#65685F] tabular-nums">
              {data.currentSeason.displayName} season · Ends in{" "}
              {formatCountdown(remainingMs)} · Qualification requires{" "}
              {data.currentSeason.qualificationThreshold} matches
            </p>
            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center border border-[#185440] bg-[#185440] px-4 py-1.5 text-xs font-medium text-[#FCFAF4] hover:bg-[#134232]"
              >
                View Global Rankings
              </Link>
            </div>
          </section>
        ) : data ? (
          <>
            {/* Past Season Champions */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#65685F]">
                Season Champions
              </h2>

              <div className="divide-y divide-[#D6D2C5] border border-[#D6D2C5] bg-[#FCFAF4]">
                {data.seasons.map((season) => (
                  <div key={season.seasonId} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h3 className="font-editorial text-base font-semibold text-[#20251F]">
                          {season.displayName}
                        </h3>
                        <p className="text-[11px] text-[#65685F] tabular-nums">
                          {season.totalMatches.toLocaleString()} eligible matches · Qualified
                          at {season.qualificationThreshold}+ matches
                        </p>
                      </div>
                      <Link
                        href={`/hall-of-fame/${season.seasonId}`}
                        className="text-xs font-medium text-[#185440] underline underline-offset-2 hover:text-[#20251F]"
                      >
                        Full standings
                      </Link>
                    </div>

                    {!season.hasChampion || season.champions.length === 0 ? (
                      <p className="text-xs text-[#65685F]">
                        No team qualified this season.
                      </p>
                    ) : (
                      <div className="space-y-2 pt-1">
                        {season.champions.map((champ) => {
                          const teamMeta =
                            IPL_TEAMS.find(
                              (t) => t.id === (champ.teamCode as TeamId),
                            ) ?? IPL_TEAMS[0]!;
                          return (
                            <div
                              key={champ.teamCode}
                              className="flex items-center justify-between gap-3 border border-[#D6D2C5]/70 bg-[#F5F2E9]/50 px-3 py-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <TeamLogo
                                  team={teamMeta}
                                  size="md"
                                  fallbackMode="monogram"
                                  className="shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-semibold text-[#20251F]">
                                    {champ.fullName}
                                  </div>
                                  <div className="text-[11px] text-[#185440] font-medium">
                                    {season.champions.length > 1
                                      ? "Joint Champion"
                                      : "Champion"}
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0 text-right tabular-nums text-xs">
                                <div className="font-bold text-[#20251F]">
                                  Rating {champ.roundedRating}
                                </div>
                                <div className="text-[11px] text-[#65685F]">
                                  {champ.matchesPlayed} matches
                                  {champ.accuracy !== null
                                    ? ` · ${champ.accuracy}% accuracy`
                                    : ""}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Championship Records Table */}
            <section className="border border-[#D6D2C5] bg-[#FCFAF4]">
              <div className="border-b border-[#D6D2C5] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#65685F]">
                Championship Records
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]">
                      <th className="px-3 py-2 text-left font-semibold">Franchise</th>
                      <th className="px-3 py-2 text-right font-semibold">Titles</th>
                      <th className="px-3 py-2 text-right font-semibold">Runner-up</th>
                      <th className="px-3 py-2 text-right font-semibold">Top 3</th>
                      <th className="px-3 py-2 text-right font-semibold">Best Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6D2C5]/70">
                    {data.championshipRecords.map((rec) => {
                      const teamMeta =
                        IPL_TEAMS.find(
                          (t) => t.id === (rec.teamCode as TeamId),
                        ) ?? IPL_TEAMS[0]!;
                      return (
                        <tr key={rec.teamCode}>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <TeamLogo
                                team={teamMeta}
                                size="sm"
                                fallbackMode="monogram"
                                className="shrink-0"
                              />
                              <span className="font-medium text-[#20251F]">
                                {rec.fullName}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-[#20251F]">
                            {rec.championships}
                          </td>
                          <td className="px-3 py-2 text-right text-[#65685F]">
                            {rec.runnerUps}
                          </td>
                          <td className="px-3 py-2 text-right text-[#65685F]">
                            {rec.topThreeFinishes}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-[#20251F]">
                            {rec.bestFinalRating ?? "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
