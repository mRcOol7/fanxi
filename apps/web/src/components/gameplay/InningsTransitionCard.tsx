"use client";

import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";

export type InningsTransitionKind =
  | "first_innings"
  | "innings_break"
  | "target_chase"
  | "super_over";

interface InningsTransitionCardProps {
  kind: InningsTransitionKind;
  battingTeamId: TeamId;
  bowlingTeamId: TeamId;
  firstInningsRuns?: number;
  firstInningsWickets?: number;
  firstInningsOvers?: string;
  fours?: number;
  sixes?: number;
  target?: number;
  countdownSeconds?: number;
}

export function InningsTransitionCard({
  kind,
  battingTeamId,
  bowlingTeamId,
  firstInningsRuns = 18,
  firstInningsWickets = 1,
  firstInningsOvers = "1.0",
  fours = 2,
  sixes = 1,
  target = 19,
  countdownSeconds = 5,
}: InningsTransitionCardProps) {
  const battingTeam = IPL_TEAMS.find((t) => t.id === battingTeamId) ?? IPL_TEAMS[0]!;
  const bowlingTeam = IPL_TEAMS.find((t) => t.id === bowlingTeamId) ?? IPL_TEAMS[1]!;

  const heading =
    kind === "first_innings"
      ? "First Innings"
      : kind === "innings_break"
        ? "Innings Break"
        : kind === "target_chase"
          ? "Second Innings — Target Chase"
          : "Super Over";

  return (
    <section
      aria-label={heading}
      className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
        <span className={kind === "super_over" ? "text-[#AB422B]" : "text-[#185440]"}>
          {heading}
        </span>
        {kind === "innings_break" && (
          <span className="text-[#185440] tabular-nums">
            Chase begins in {countdownSeconds}s
          </span>
        )}
      </div>

      {/* Batting vs Bowling Teams */}
      <div className="flex items-center justify-between gap-3 border-y border-[#D6D2C5]/70 py-3">
        <div className="flex items-center gap-2.5">
          <TeamLogo team={battingTeam} size="md" fallbackMode="monogram" />
          <div>
            <div className="text-xs font-bold text-[#20251F]">{battingTeam.shortName}</div>
            <div className="text-[11px] font-medium text-[#185440]">Batting</div>
          </div>
        </div>

        <span className="text-xs font-medium text-[#65685F]">vs</span>

        <div className="flex items-center gap-2.5 text-right">
          <div>
            <div className="text-xs font-bold text-[#20251F]">{bowlingTeam.shortName}</div>
            <div className="text-[11px] font-medium text-[#65685F]">Bowling</div>
          </div>
          <TeamLogo team={bowlingTeam} size="md" fallbackMode="monogram" />
        </div>
      </div>

      {/* Transition-Specific Details */}
      {kind === "first_innings" && (
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#20251F]">
          <span>6 Balls</span>
          <span>·</span>
          <span>2 Wickets</span>
        </div>
      )}

      {kind === "innings_break" && (
        <div className="space-y-2 text-center tabular-nums">
          <div className="font-editorial text-2xl font-bold text-[#20251F]">
            {firstInningsRuns}/{firstInningsWickets}{" "}
            <span className="text-sm font-normal text-[#65685F]">
              ({firstInningsOvers} ov)
            </span>
          </div>
          <div className="text-xs text-[#65685F]">
            {fours} {fours === 1 ? "Four" : "Fours"} · {sixes}{" "}
            {sixes === 1 ? "Six" : "Sixes"}
          </div>
          <div className="pt-1 text-sm font-semibold text-[#185440]">
            Target: {target} runs
          </div>
        </div>
      )}

      {kind === "target_chase" && (
        <div className="space-y-1 text-center tabular-nums">
          <div className="font-editorial text-xl font-bold text-[#185440]">
            Target: {target} runs
          </div>
          <p className="text-xs text-[#65685F]">
            {battingTeam.shortName} need {target} runs off 6 balls (2 wickets in hand)
          </p>
        </div>
      )}

      {kind === "super_over" && (
        <div className="grid grid-cols-2 gap-2 text-center text-xs text-[#20251F] sm:grid-cols-4">
          <div className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-1.5">3 Balls</div>
          <div className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-1.5">1 Wicket</div>
          <div className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-1.5">8s Timer</div>
          <div className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-1.5">1 Defensive</div>
          <p className="col-span-2 sm:col-span-4 pt-1 text-[11px] text-[#65685F]">
            Scores tied — batting order alternates for the Super Over.
          </p>
        </div>
      )}
    </section>
  );
}
