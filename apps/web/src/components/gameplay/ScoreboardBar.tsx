"use client";

import { motion } from "motion/react";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { TeamLogo } from "@/components/TeamLogo";
import type { PreviewRole } from "@/features/gameplay/previewFixtures";
import { cn } from "@/utils/cn";

interface ScoreboardBarProps {
  userTeamId: TeamId;
  opponentTeamId: TeamId;
  role: PreviewRole;
  runs: number;
  wickets: number;
  ballsBowled: number;
  maxBalls?: number;
  target: number | null;
}

export function ScoreboardBar({
  userTeamId,
  opponentTeamId,
  role,
  runs,
  wickets,
  ballsBowled,
  maxBalls = 6,
  target,
}: ScoreboardBarProps) {
  const userTeam = IPL_TEAMS.find((t) => t.id === userTeamId) ?? IPL_TEAMS[0]!;
  const opponentTeam =
    IPL_TEAMS.find((t) => t.id === opponentTeamId) ?? IPL_TEAMS[1]!;

  const ballsRemaining = Math.max(0, maxBalls - ballsBowled);
  const overNotation = ballsBowled === 6 ? "1.0" : `0.${ballsBowled}`;
  const requiredRuns = target !== null ? Math.max(0, target - runs) : null;

  const userIsBatting = role === "batting";

  return (
    <section
      aria-label="Match Scoreboard"
      className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-2.5 sm:px-4 sm:py-3"
    >
      <div className="flex items-center justify-between gap-2">
        {/* User Team */}
        <div className="flex items-center gap-2 min-w-0">
          <TeamLogo team={userTeam} size="md" fallbackMode="monogram" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold tracking-wide text-[#20251F]">
                {userTeam.shortName}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
                You
              </span>
            </div>
            <div className="text-[11px] text-[#65685F]">
              {userIsBatting ? "Batting" : "Bowling"}
            </div>
          </div>
        </div>

        {/* Center Score & Over */}
        <div className="text-center tabular-nums">
          <motion.div
            key={`${runs}-${wickets}`}
            initial={{ scale: 1.08, opacity: 0.7 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.18 }}
            className="font-editorial text-2xl font-bold leading-none text-[#20251F] sm:text-3xl"
          >
            {runs}/{wickets}
          </motion.div>
          <div className="mt-1 text-[11px] text-[#65685F]">
            Over {overNotation} · {ballsRemaining} {ballsRemaining === 1 ? "ball" : "balls"} left
          </div>
          {target !== null && requiredRuns !== null && (
            <div className="mt-0.5 text-[11px] font-semibold text-[#185440]">
              Target {target} · Need {requiredRuns}
            </div>
          )}
        </div>

        {/* Opponent Team */}
        <div className="flex items-center justify-end gap-2 min-w-0 text-right">
          <div className="min-w-0">
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
                Opp
              </span>
              <span className="text-xs font-bold tracking-wide text-[#20251F]">
                {opponentTeam.shortName}
              </span>
            </div>
            <div className="text-[11px] text-[#65685F]">
              {userIsBatting ? "Bowling" : "Batting"}
            </div>
          </div>
          <TeamLogo team={opponentTeam} size="md" fallbackMode="monogram" />
        </div>
      </div>

      <div className={cn("sr-only")}>
        {userTeam.shortName} vs {opponentTeam.shortName}
      </div>
    </section>
  );
}
