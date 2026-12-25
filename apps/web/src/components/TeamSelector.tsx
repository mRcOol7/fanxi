"use client";

import { IPL_TEAMS, type IplTeam, type TeamId } from "@/config/teams";
import { TeamLogo } from "@/components/TeamLogo";
import { cn } from "@/utils/cn";

interface TeamSelectorProps {
  selectedTeamId: TeamId | null;
  onSelectTeam: (team: IplTeam) => void;
}

export function TeamSelector({ selectedTeamId, onSelectTeam }: TeamSelectorProps) {
  const selectedTeam = IPL_TEAMS.find((t) => t.id === selectedTeamId) ?? null;

  return (
    <section aria-labelledby="team-selection-heading" className="py-5 border-b border-[#D6D2C5]">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2
          id="team-selection-heading"
          className="text-xs font-semibold uppercase tracking-wider text-[#65685F]"
        >
          1. Select Your Team
        </h2>
        <span className="text-xs text-[#65685F]">
          {selectedTeam ? (
            <span className="font-medium text-[#185440]">{selectedTeam.fullName}</span>
          ) : (
            "No team selected"
          )}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {IPL_TEAMS.map((team) => {
          const isSelected = team.id === selectedTeamId;
          return (
            <button
              key={team.id}
              type="button"
              onClick={() => onSelectTeam(team)}
              aria-pressed={isSelected}
              title={team.fullName}
              className={cn(
                "relative flex items-center gap-2.5 border px-2.5 py-2 text-left transition-colors",
                isSelected
                  ? "border-[#185440] bg-[#FCFAF4] text-[#20251F]"
                  : "border-[#D6D2C5] bg-[#FCFAF4]/60 text-[#20251F] hover:border-[#65685F] hover:bg-[#FCFAF4]",
              )}
            >
              <TeamLogo team={team} size="sm" />
              <span className="text-xs font-semibold tracking-wide">{team.shortName}</span>
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="ml-auto h-1.5 w-1.5 rounded-full bg-[#185440]"
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
