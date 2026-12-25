"use client";

import { IPL_TEAMS, type IplTeam, type TeamId } from "@/config/teams";
import { TeamLogo } from "@/components/TeamLogo";
import { cn } from "@/utils/cn";

interface TeamSelectorProps {
  selectedTeamId: TeamId | null;
  onSelectTeam: (team: IplTeam) => void;
  isSaving?: boolean;
  isLocked?: boolean;
  errorMessage?: string | null;
}

export function TeamSelector({
  selectedTeamId,
  onSelectTeam,
  isSaving = false,
  isLocked = false,
  errorMessage = null,
}: TeamSelectorProps) {
  const selectedTeam = IPL_TEAMS.find((t) => t.id === selectedTeamId) ?? null;

  return (
    <section aria-labelledby="team-selection-heading" className="border-b border-[#D6D2C5] py-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2
          id="team-selection-heading"
          className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]"
        >
          1. Select Your Team
        </h2>
        {isSaving && <span className="text-[11px] text-[#65685F]">Saving...</span>}
      </div>

      <div className="grid grid-cols-5 gap-1 sm:gap-2">
        {IPL_TEAMS.map((team) => {
          const isSelected = team.id === selectedTeamId;
          const isDisabled = isSaving || (isLocked && !isSelected);

          return (
            <button
              key={team.id}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectTeam(team)}
              aria-pressed={isSelected}
              title={team.fullName}
              className={cn(
                "flex min-h-[44px] flex-col items-center justify-center gap-1 border-b-2 px-1 py-2 text-center transition-colors",
                isSelected
                  ? "border-b-[#185440] bg-[#FCFAF4] text-[#185440]"
                  : "border-b-transparent bg-transparent text-[#20251F] hover:bg-[#FCFAF4]/70",
                isDisabled && !isSelected ? "opacity-50 cursor-not-allowed" : "",
              )}
            >
              <TeamLogo team={team} size="lg" fallbackMode="none" />
              <span className="text-xs font-semibold tracking-wide">{team.shortName}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#65685F]">
          {selectedTeam ? (
            <>
              Representing:{" "}
              <span className="font-medium text-[#185440]">{selectedTeam.fullName}</span>
              {isLocked ? " (Locked for season)" : ""}
            </>
          ) : (
            "Select an IPL franchise above."
          )}
        </p>

        {errorMessage && (
          <p role="alert" className="text-xs font-medium text-[#AB422B]">
            {errorMessage}
          </p>
        )}
      </div>
    </section>
  );
}
