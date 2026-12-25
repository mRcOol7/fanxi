"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { BotDifficulty } from "@fanxi/shared";
import type { DifficultyLevel, QuizCategory } from "@/config/game";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { cn } from "@/utils/cn";

interface PracticeSetupModalProps {
  isOpen: boolean;
  userTeamId: TeamId | null;
  category: QuizCategory;
  difficultyMode: DifficultyLevel;
  isStarting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onStart: (params: {
    opponentTeamCode: string;
    botDifficulty: BotDifficulty;
  }) => Promise<void> | void;
}

const BOT_LEVELS: Array<{ id: BotDifficulty; label: string; hint: string }> = [
  { id: "beginner", label: "Beginner", hint: "60% / 40% / 25%" },
  { id: "intermediate", label: "Intermediate", hint: "80% / 60% / 40%" },
  { id: "expert", label: "Expert", hint: "95% / 80% / 65%" },
];

export function PracticeSetupModal({
  isOpen,
  userTeamId,
  category,
  difficultyMode,
  isStarting,
  errorMessage,
  onClose,
  onStart,
}: PracticeSetupModalProps) {
  const [opponentCode, setOpponentCode] = useState<string>("random");
  const [botDifficulty, setBotDifficulty] =
    useState<BotDifficulty>("intermediate");

  if (!isOpen) return null;

  const userTeam = IPL_TEAMS.find((t) => t.id === userTeamId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="practice-setup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/40 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#D6D2C5] pb-3">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
              Unranked Practice
            </span>
            <h2
              id="practice-setup-title"
              className="font-editorial text-xl font-semibold text-[#20251F]"
            >
              Practice vs Computer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-[#65685F] hover:text-[#20251F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="text-xs text-[#65685F] space-y-1">
          <div>
            Your Team:{" "}
            <strong className="text-[#20251F]">
              {userTeam ? userTeam.fullName : "None selected"}
            </strong>
          </div>
          <div>
            Match Setup:{" "}
            <strong className="text-[#20251F]">
              {category} · {difficultyMode}
            </strong>
          </div>
        </div>

        {/* Opponent Franchise */}
        <div>
          <label
            htmlFor="practice-opponent"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]"
          >
            Opponent Franchise
          </label>
          <select
            id="practice-opponent"
            value={opponentCode}
            onChange={(e) => setOpponentCode(e.target.value)}
            className="mt-1.5 w-full border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-2 text-xs font-medium text-[#20251F] focus:border-[#185440] focus:outline-none"
          >
            <option value="random">Random Rival</option>
            {IPL_TEAMS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName} ({t.shortName})
              </option>
            ))}
          </select>
        </div>

        {/* Bot Difficulty */}
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
            Computer Difficulty
          </span>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {BOT_LEVELS.map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setBotDifficulty(lvl.id)}
                className={cn(
                  "border px-2 py-2 text-center transition-colors",
                  botDifficulty === lvl.id
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                )}
              >
                <div className="text-xs font-semibold">{lvl.label}</div>
                <div className="text-[10px] opacity-80">{lvl.hint}</div>
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-[#65685F]">
          Practice matches do not affect personal rating, global rankings, or seasonal team locks.
        </p>

        {errorMessage && (
          <p role="alert" className="text-xs font-medium text-[#AB422B]">
            {errorMessage}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[#D6D2C5] pt-3">
          <button
            type="button"
            onClick={onClose}
            className="border border-[#D6D2C5] bg-[#F5F2E9] px-3.5 py-2 text-xs font-medium text-[#20251F]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!userTeam || isStarting}
            onClick={() =>
              void onStart({
                opponentTeamCode: opponentCode,
                botDifficulty,
              })
            }
            className="bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4] hover:opacity-95 disabled:opacity-50"
          >
            {isStarting ? "Starting..." : "Start Practice Match"}
          </button>
        </div>
      </div>
    </div>
  );
}
