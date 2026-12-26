"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Download, Share2 } from "lucide-react";
import type {
  PlayerMatchRatingChange,
  TeamMatchContribution,
} from "@fanxi/shared";
import { ReportQuestionModal } from "@/components/gameplay/ReportQuestionModal";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS } from "@/config/teams";
import type {
  InningsSummary,
  MatchResultFixture,
  TeamScorecardRow,
} from "@/features/gameplay/resultFixtures";
import { generateMatchResultPng } from "@/utils/shareResultImage";
import { cn } from "@/utils/cn";

interface MatchResultCardProps {
  fixture: MatchResultFixture;
  isPractice?: boolean;
  isFriend?: boolean;
  isRematch?: boolean;
  ratingChanges?: {
    you: PlayerMatchRatingChange | null;
  } | null;
  teamContribution?: TeamMatchContribution | null;
  youTeamCode?: string;
  opponentTeamCode?: string;
  matchId?: string;
  csrfToken?: string | null;
  onPlayAgain?: () => void;
  onRematch?: () => void;
  onCreateNewRoom?: () => void;
}

export function MatchResultCard({
  fixture,
  isPractice = false,
  isFriend = false,
  isRematch = false,
  ratingChanges = null,
  teamContribution = null,
  youTeamCode,
  opponentTeamCode,
  matchId,
  csrfToken = null,
  onPlayAgain,
  onRematch,
  onCreateNewRoom,
}: MatchResultCardProps) {
  const [expandedInnings, setExpandedInnings] = useState<Record<string, boolean>>({});
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [reportedBalls, setReportedBalls] = useState<Record<string, boolean>>({});
  const [reportTarget, setReportTarget] = useState<{
    key: string;
    questionText: string;
    matchBall: {
      matchId: string;
      superOverRound: number;
      inningsNumber: number;
      ballNumber: number;
    };
  } | null>(null);

  const winnerTeam = fixture.winnerTeamId
    ? IPL_TEAMS.find((t) => t.id === fixture.winnerTeamId) ?? null
    : null;

  const badgeLabel =
    fixture.outcomeType === "victory"
      ? "Victory"
      : fixture.outcomeType === "defeat"
        ? "Defeat"
        : "Draw";

  const toggleInnings = (label: string) => {
    setExpandedInnings((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const handleShare = async () => {
    setShareStatus("Generating image...");
    try {
      const blob = await generateMatchResultPng(fixture, { isPractice, isFriend });
      const file = new File([blob], "fanxi-match-result.png", {
        type: "image/png",
      });

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            title: "FanXI — Brain Cricket",
            text: fixture.headline,
            files: [file],
          });
          setShareStatus("Shared.");
          return;
        } catch {
          // Fall back to PNG download if native share sheet is unavailable
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "fanxi-match-result.png";
      a.click();
      URL.revokeObjectURL(url);
      setShareStatus("Downloaded fanxi-match-result.png");
    } catch {
      setShareStatus("Could not share or download image.");
    }
  };

  const allInnings: InningsSummary[] = [
    ...fixture.innings,
    ...(fixture.superOverInnings ?? []),
  ];

  return (
    <div className="space-y-4">
      {/* 1. Match Result Summary */}
      <section
        aria-label="Match Result"
        className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 text-center space-y-3"
      >
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
          <span
            className={cn(
              fixture.outcomeType === "victory"
                ? "text-[#185440]"
                : fixture.outcomeType === "defeat"
                  ? "text-[#AB422B]"
                  : "text-[#65685F]",
            )}
          >
            {badgeLabel}
          </span>
          <span className="text-[#65685F]">
            {isPractice
              ? "Practice Match"
              : isFriend
                ? "Friendly Match"
                : "Match Complete"}
          </span>
        </div>

        {winnerTeam && (
          <div className="flex justify-center pt-1">
            <TeamLogo team={winnerTeam} size="lg" fallbackMode="monogram" />
          </div>
        )}

        <h2 className="font-editorial text-2xl font-bold text-[#20251F]">
          {fixture.headline}
        </h2>

        <div className="grid grid-cols-2 gap-2 border-t border-[#D6D2C5] pt-3 text-xs tabular-nums">
          {fixture.innings.map((inn) => {
            const team = IPL_TEAMS.find((t) => t.id === inn.battingTeamId)!;
            return (
              <div key={inn.label} className="flex items-center justify-center gap-2">
                <TeamLogo team={team} size="sm" fallbackMode="monogram" />
                <span className="font-semibold text-[#20251F]">
                  {team.shortName} {inn.runs}/{inn.wickets}
                </span>
                <span className="text-[#65685F]">({inn.overs})</span>
              </div>
            );
          })}
        </div>

        {fixture.superOverInnings && (
          <div className="border-t border-[#D6D2C5]/70 pt-2 text-xs text-[#65685F] tabular-nums">
            <span className="font-semibold text-[#20251F] mr-2">Super Over:</span>
            {fixture.superOverInnings
              .map((so) => {
                const t = IPL_TEAMS.find((x) => x.id === so.battingTeamId)!;
                return `${t.shortName} ${so.runs}/${so.wickets} (${so.overs})`;
              })
              .join(" · ")}
          </div>
        )}

        {/* Ranked Elo Rating Update or Unranked Note */}
        {ratingChanges?.you ? (
          <div className="border-t border-[#D6D2C5]/70 pt-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
              Your Ranked Rating Update
            </div>
            <RatingDeltaPanel
              label={`You${youTeamCode ? ` (${youTeamCode.toUpperCase()})` : ""}`}
              change={ratingChanges.you}
            />
            {teamContribution && (
              <div className="mt-2.5 border border-[#D6D2C5] bg-[#F5F2E9]/50 px-3 py-2 text-left text-xs tabular-nums">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
                  Your team contribution
                </div>
                {teamContribution.status === "excluded" ? (
                  <p className="mt-1 text-[11px] text-[#65685F]">
                    {teamContribution.exclusionReason}
                  </p>
                ) : teamContribution.season ? (
                  <div className="mt-1 space-y-0.5">
                    {(() => {
                      const oldVal = teamContribution.season.oldAdjustedRating;
                      const newVal = teamContribution.season.newAdjustedRating;
                      const delta = newVal - oldVal;
                      const deltaRounded = Number(delta.toFixed(2));
                      const sign = deltaRounded > 0 ? "+" : "";
                      const deltaColor =
                        deltaRounded > 0
                          ? "text-[#185440]"
                          : deltaRounded < 0
                            ? "text-[#AB422B]"
                            : "text-[#65685F]";
                      return (
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-medium text-[#20251F]">
                            {teamContribution.teamCode.toUpperCase()} ·{" "}
                            {deltaRounded === 0 ? (
                              <span>{newVal.toFixed(2)} (unchanged)</span>
                            ) : (
                              <span>
                                {oldVal.toFixed(2)} →{" "}
                                <strong className={deltaColor}>
                                  {newVal.toFixed(2)}
                                </strong>{" "}
                                <span className={deltaColor}>
                                  ({sign}
                                  {delta.toFixed(2)})
                                </span>
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })()}
                    <div className="text-[11px] text-[#65685F]">
                      {teamContribution.season.matchesPlayed} of{" "}
                      {teamContribution.season.qualificationThreshold} qualifying matches
                      {teamContribution.season.isProvisional
                        ? " · Provisional"
                        : " · Qualified"}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : (
          <p className="border-t border-[#D6D2C5]/70 pt-2.5 text-[11px] text-[#65685F]">
            {isPractice
              ? "Practice match · Your ratings remain unchanged."
              : isFriend
                ? "Friendly match · Ratings remain unchanged."
                : isRematch
                  ? "Rematch · Unranked match, ratings remain unchanged."
                  : "Unranked or abandoned match · Ratings remain unchanged."}
          </p>
        )}
      </section>

      {/* 2. Detailed Scorecard */}
      <ScorecardTable title="Match Scorecard" rows={fixture.teamStats} />

      {fixture.superOverStats && (
        <ScorecardTable
          title="Super Over Scorecard"
          rows={fixture.superOverStats}
        />
      )}

      {/* 3. Expandable Ball-by-Ball History */}
      <section
        aria-label="Ball-by-Ball History"
        className="border border-[#D6D2C5] bg-[#FCFAF4] divide-y divide-[#D6D2C5]"
      >
        <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#65685F]">
          Ball-by-Ball History
        </div>

        {allInnings.map((inn) => {
          const team = IPL_TEAMS.find((t) => t.id === inn.battingTeamId)!;
          const isOpen = Boolean(expandedInnings[inn.label]);

          return (
            <div key={inn.label}>
              <button
                type="button"
                onClick={() => toggleInnings(inn.label)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-[#F5F2E9]/70"
              >
                <span className="font-semibold text-[#20251F]">
                  {inn.label} · {team.shortName} {inn.runs}/{inn.wickets} ({inn.overs})
                </span>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#65685F]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#65685F]" />
                )}
              </button>

              {isOpen && (
                <div className="divide-y divide-[#D6D2C5]/70 border-t border-[#D6D2C5] bg-[#F5F2E9]/60 px-4">
                  {inn.balls.map((b) => (
                    <div key={`${inn.label}-${b.ballNumber}`} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2 tabular-nums">
                        <span className="font-semibold text-[#20251F]">
                          {b.overNotation} · {b.strategy}
                        </span>
                        <span
                          className={cn(
                            "font-bold",
                            b.resultLabel === "W" ? "text-[#AB422B]" : "text-[#185440]",
                          )}
                        >
                          {b.resultLabel === "W" ? "WICKET" : `${b.resultLabel} runs`} ({b.updatedScore})
                        </span>
                      </div>
                      <p className="text-[#20251F]">{b.questionText}</p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#65685F]">
                        <span>
                          You: {b.userOutcome} · Opp: {b.opponentOutcome} · Answer:{" "}
                          <strong className="text-[#20251F]">{b.correctAnswer}</strong>
                        </span>
                        {matchId && csrfToken && (
                          <button
                            type="button"
                            disabled={Boolean(reportedBalls[`${inn.label}-${b.ballNumber}`])}
                            onClick={() => {
                              const soMatch = /Super Over\s*(\d+)/i.exec(inn.label);
                              const superOverRound = soMatch ? Number(soMatch[1]) : 0;
                              const inningsNumber = inn.label.includes("2nd") ? 2 : 1;
                              setReportTarget({
                                key: `${inn.label}-${b.ballNumber}`,
                                questionText: b.questionText,
                                matchBall: {
                                  matchId,
                                  superOverRound,
                                  inningsNumber,
                                  ballNumber: b.ballNumber,
                                },
                              });
                            }}
                            className="shrink-0 underline underline-offset-2 hover:text-[#20251F] disabled:no-underline disabled:opacity-60"
                          >
                            {reportedBalls[`${inn.label}-${b.ballNumber}`]
                              ? "Reported"
                              : "Report question"}
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#65685F]">{b.explanation}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* 4. Result Actions */}
      <section aria-label="Result Actions" className="space-y-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {isFriend ? (
            <button
              type="button"
              onClick={onCreateNewRoom}
              className="min-h-[40px] bg-[#185440] px-3 py-2 text-xs font-medium text-[#FCFAF4] hover:opacity-95"
            >
              Create New Room
            </button>
          ) : (
            <button
              type="button"
              disabled={!onPlayAgain}
              aria-disabled={!onPlayAgain}
              onClick={onPlayAgain}
              className={cn(
                "min-h-[40px] px-3 py-2 text-xs font-medium text-[#FCFAF4]",
                onPlayAgain
                  ? "bg-[#185440] hover:opacity-95"
                  : "bg-[#185440]/60 cursor-not-allowed",
              )}
            >
              Play Again
            </button>
          )}

          <button
            type="button"
            disabled={!onRematch}
            aria-disabled={!onRematch}
            onClick={onRematch}
            className={cn(
              "min-h-[40px] border px-3 py-2 text-xs font-medium",
              onRematch
                ? "border-[#185440] text-[#185440] hover:bg-[#185440] hover:text-[#FCFAF4]"
                : "border-[#185440]/45 text-[#185440]/65 cursor-not-allowed",
            )}
          >
            Rematch
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="col-span-2 sm:col-span-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 border border-[#185440] bg-[#FCFAF4] px-3 py-2 text-xs font-medium text-[#185440] hover:bg-[#185440] hover:text-[#FCFAF4]"
          >
            <Share2 className="h-3.5 w-3.5" />
            <Download className="h-3.5 w-3.5" />
            <span>Share Result</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
          <div className="flex items-center gap-4">
            <Link
              href="/#global-rankings-heading"
              className="font-medium text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4 hover:text-[#185440]"
            >
              View Rankings
            </Link>
            <Link
              href="/"
              className="font-medium text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4 hover:text-[#185440]"
            >
              Home
            </Link>
          </div>

          {shareStatus && <span className="text-[11px] text-[#185440]">{shareStatus}</span>}
        </div>
      </section>

      {reportTarget && csrfToken && (
        <ReportQuestionModal
          questionText={reportTarget.questionText}
          matchBall={reportTarget.matchBall}
          csrfToken={csrfToken}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => {
            setReportedBalls((prev) => ({
              ...prev,
              [reportTarget.key]: true,
            }));
          }}
        />
      )}
    </div>
  );
}

function ScorecardTable({
  title,
  rows,
}: {
  title: string;
  rows: [TeamScorecardRow, TeamScorecardRow];
}) {
  const [a, b] = rows;
  const teamA = IPL_TEAMS.find((t) => t.id === a.teamId)!;
  const teamB = IPL_TEAMS.find((t) => t.id === b.teamId)!;
  const sameTeam = teamA.id === teamB.id;

  const metrics: Array<{ label: string; valA: string | number; valB: string | number }> = [
    { label: "Runs", valA: a.runs, valB: b.runs },
    { label: "Balls Faced", valA: a.ballsFaced, valB: b.ballsFaced },
    { label: "Wickets Lost", valA: a.wicketsLost, valB: b.wicketsLost },
    { label: "Wickets Taken", valA: a.wicketsTaken, valB: b.wicketsTaken },
    { label: "Fours / Sixes", valA: `${a.fours} / ${a.sixes}`, valB: `${b.fours} / ${b.sixes}` },
    { label: "Dot Balls (Bowling)", valA: a.dotBalls, valB: b.dotBalls },
    { label: "Strike Rate", valA: a.strikeRate, valB: b.strikeRate },
    { label: "Bowling Economy", valA: a.bowlingEconomy, valB: b.bowlingEconomy },
  ];

  return (
    <section className="border border-[#D6D2C5] bg-[#FCFAF4]">
      <div className="border-b border-[#D6D2C5] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#65685F]">
        {title}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]">
              <th className="px-3 py-2 text-left font-semibold">Metric</th>
              <th className="px-3 py-2 text-right font-semibold">
                {sameTeam ? `${teamA.shortName} (You)` : `${teamA.shortName} (You)`}
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                {sameTeam ? `${teamB.shortName} (Opp)` : teamB.shortName}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D6D2C5]/70">
            {metrics.map((m) => (
              <tr key={m.label}>
                <td className="px-3 py-1.5 text-[#65685F]">{m.label}</td>
                <td className="px-3 py-1.5 text-right font-medium text-[#20251F]">{m.valA}</td>
                <td className="px-3 py-1.5 text-right font-medium text-[#20251F]">{m.valB}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="border-t border-[#D6D2C5] bg-[#F5F2E9]/50 px-3 py-2.5 text-xs tabular-nums">
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
          Your Performance Breakdown
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
          <div>
            <span className="text-[#65685F]">Correct / Wrong: </span>
            <strong className="text-[#20251F]">
              {a.correctAnswers} / {a.incorrectAnswers}
            </strong>
          </div>
          <div>
            <span className="text-[#65685F]">Timeouts: </span>
            <strong className="text-[#20251F]">{a.timeouts}</strong>
          </div>
          <div>
            <span className="text-[#65685F]">Accuracy: </span>
            <strong className="text-[#20251F]">{a.accuracy}</strong>
          </div>
          <div>
            <span className="text-[#65685F]">Def / Bal / Agg: </span>
            <strong className="text-[#20251F]">
              {a.strategies.defensive} / {a.strategies.balanced} / {a.strategies.aggressive}
            </strong>
          </div>
        </div>
      </div>
    </section>
  );
}

function RatingDeltaPanel({
  label,
  change,
}: {
  label: string;
  change: PlayerMatchRatingChange;
}) {
  const [displayRating, setDisplayRating] = useState(change.oldRating);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplayRating(change.newRating);
      return;
    }

    const start = change.oldRating;
    const end = change.newRating;
    if (start === end) {
      setDisplayRating(end);
      return;
    }

    let frameId = 0;
    const durationMs = 550;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayRating(Math.round(start + (end - start) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [change.oldRating, change.newRating]);

  const signedDelta =
    change.delta > 0 ? `+${change.delta}` : String(change.delta);
  const deltaColor =
    change.delta > 0
      ? "text-[#185440]"
      : change.delta < 0
        ? "text-[#AB422B]"
        : "text-[#65685F]";

  return (
    <div className="border border-[#D6D2C5] bg-[#F5F2E9]/60 px-3 py-2 text-left text-xs tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-[#20251F]">{label}</span>
        <span className={cn("font-semibold", deltaColor)}>{signedDelta}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <span className="text-[#65685F]">
          {change.oldRating} →{" "}
          <strong className="text-sm text-[#20251F]">{displayRating}</strong>
        </span>
        <span className="text-[11px] font-medium text-[#20251F]">
          {change.newLevel}
        </span>
      </div>
      {change.promoted && (
        <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
          Promoted to {change.newLevel}
        </div>
      )}
      {change.isForfeit && change.multiplier === 2 && (
        <div className="mt-0.5 text-[10px] text-[#AB422B]">
          2× forfeit penalty applied
        </div>
      )}
    </div>
  );
}
