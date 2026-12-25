"use client";

import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";

interface MatchIntroCardProps {
  userTeamId: TeamId;
  opponentTeamId: TeamId;
  category: string;
  difficulty: string;
  countdownSeconds: number;
}

export function MatchIntroCard({
  userTeamId,
  opponentTeamId,
  category,
  difficulty,
  countdownSeconds,
}: MatchIntroCardProps) {
  const userTeam = IPL_TEAMS.find((t) => t.id === userTeamId) ?? IPL_TEAMS[0]!;
  const opponentTeam =
    IPL_TEAMS.find((t) => t.id === opponentTeamId) ?? IPL_TEAMS[1]!;

  return (
    <section
      aria-label="Match Introduction"
      className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 space-y-4 text-center"
    >
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
        <span>Opponent Found</span>
        <span className="text-[#185440] tabular-nums">Starting in {countdownSeconds}s</span>
      </div>

      <div className="flex items-center justify-center gap-4 sm:gap-8 py-1">
        <div className="flex flex-col items-center gap-1.5">
          <TeamLogo team={userTeam} size="lg" fallbackMode="monogram" />
          <span className="text-sm font-bold text-[#20251F]">{userTeam.shortName}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
            You
          </span>
        </div>

        <span className="font-editorial text-lg font-semibold text-[#65685F]">vs</span>

        <div className="flex flex-col items-center gap-1.5">
          <TeamLogo team={opponentTeam} size="lg" fallbackMode="monogram" />
          <span className="text-sm font-bold text-[#20251F]">{opponentTeam.shortName}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
            Opponent
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-[#D6D2C5] pt-3 text-xs text-[#65685F]">
        <span>
          <strong className="text-[#20251F]">{category}</strong> · {difficulty}
        </span>
        <span>1 Over · 2 Wickets</span>
      </div>
    </section>
  );
}
