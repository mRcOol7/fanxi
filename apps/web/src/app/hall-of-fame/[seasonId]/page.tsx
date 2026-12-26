"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { APP_NAME, type SeasonArchiveDetailResponse } from "@fanxi/shared";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { fetchSeasonArchiveDetail } from "@/services/rankings.service";
import { cn } from "@/utils/cn";

export default function HistoricalSeasonDetailPage() {
  const params = useParams<{ seasonId: string }>();
  const seasonId = String(params.seasonId ?? "");

  const [data, setData] = useState<SeasonArchiveDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSeason = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSeasonArchiveDetail(seasonId);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load archived season.",
      );
    } finally {
      setLoading(false);
    }
  }, [seasonId]);

  useEffect(() => {
    void loadSeason();
  }, [loadSeason]);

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
              href="/hall-of-fame"
              className="text-[#65685F] hover:text-[#20251F]"
            >
              Hall of Fame
            </Link>
          </div>
          <span className="text-[#65685F] tabular-nums">{seasonId}</span>
        </header>

        {error && !data && (
          <div className="flex items-center justify-between border border-[#AB422B]/50 bg-[#FCFAF4] px-3 py-2.5 text-xs text-[#AB422B]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadSeason()}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1 font-medium text-[#20251F]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {loading && !data ? (
          <div className="py-8 text-center text-xs text-[#65685F]">
            Loading historical season…
          </div>
        ) : data ? (
          <>
            <section className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#D6D2C5] pb-4">
              <div>
                <h1 className="font-editorial text-2xl font-semibold text-[#20251F]">
                  {data.season.displayName} — Final Standings
                </h1>
                <p className="mt-1 text-xs text-[#65685F] tabular-nums">
                  {data.season.totalMatches.toLocaleString()} eligible matches ·
                  Qualification threshold: {data.season.qualificationThreshold} matches
                  {!data.season.hasChampion ? " · No team qualified this season." : ""}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                {data.previousSeasonId ? (
                  <Link
                    href={`/hall-of-fame/${data.previousSeasonId}`}
                    className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#FCFAF4] px-2.5 py-1 text-[#20251F] hover:border-[#185440]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 border border-[#D6D2C5]/60 px-2.5 py-1 text-[#65685F]/50">
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </span>
                )}

                {data.nextSeasonId ? (
                  <Link
                    href={`/hall-of-fame/${data.nextSeasonId}`}
                    className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#FCFAF4] px-2.5 py-1 text-[#20251F] hover:border-[#185440]"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 border border-[#D6D2C5]/60 px-2.5 py-1 text-[#65685F]/50">
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
            </section>

            <section className="divide-y divide-[#D6D2C5] border-y border-[#D6D2C5]">
              {data.standings.map((row) => {
                const teamMeta =
                  IPL_TEAMS.find((t) => t.id === (row.teamCode as TeamId)) ??
                  IPL_TEAMS[0]!;
                const awardLabel =
                  row.award === "champion"
                    ? "Champion"
                    : row.award === "runner_up"
                      ? "Runner-up"
                      : row.award === "third_place"
                        ? "Third Place"
                        : null;

                return (
                  <div
                    key={row.teamCode}
                    className={cn(
                      "flex items-center gap-3 px-2.5 py-3 text-xs tabular-nums",
                      row.award === "champion" ? "bg-[#FCFAF4]" : "bg-transparent",
                    )}
                  >
                    <span className="w-6 shrink-0 text-center font-semibold text-[#65685F]">
                      {row.finalRank !== null ? row.finalRank : "—"}
                    </span>

                    <TeamLogo
                      team={teamMeta}
                      size="md"
                      fallbackMode="monogram"
                      className="shrink-0"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="truncate text-sm font-medium text-[#20251F]">
                          {row.fullName}
                        </span>
                        {awardLabel && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
                            {awardLabel}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#65685F]">
                        {row.matchesPlayed === 0
                          ? "No matches played"
                          : `${row.matchesPlayed} matches · ${row.wins}W ${row.losses}L ${row.draws}D${
                              row.accuracy !== null ? ` · ${row.accuracy}% accuracy` : ""
                            }`}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {row.qualificationStatus === "unranked" ? (
                        <>
                          <div className="font-semibold text-[#65685F]">—</div>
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
                            {row.qualificationStatus === "qualified"
                              ? "Qualified"
                              : "Provisional"}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
