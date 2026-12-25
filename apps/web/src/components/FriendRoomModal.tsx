"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { cn } from "@/utils/cn";

interface FriendRoomModalProps {
  isOpen: boolean;
  userTeamId: TeamId | null;
  category: string;
  difficultyMode: "Standard" | "Advanced";
  categoryReady: boolean;
  isCreating: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onCreateRoom: () => Promise<void>;
  onJoinRoomCode: (roomCode: string) => void;
}

export function FriendRoomModal({
  isOpen,
  userTeamId,
  category,
  difficultyMode,
  categoryReady,
  isCreating,
  errorMessage,
  onClose,
  onCreateRoom,
  onJoinRoomCode,
}: FriendRoomModalProps) {
  const [tab, setTab] = useState<"create" | "join">("create");
  const [codeInput, setCodeInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen) return null;

  const userTeam = userTeamId
    ? IPL_TEAMS.find((t) => t.id === userTeamId) ?? null
    : null;

  const canCreate = Boolean(userTeam && categoryReady && !isCreating);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (cleaned.length !== 6) {
      setLocalError("Enter a valid 6-character room code.");
      return;
    }
    setLocalError(null);
    onJoinRoomCode(cleaned);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Play a Friend"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/40 px-4"
    >
      <div className="w-full max-w-md border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#D6D2C5] pb-3">
          <h2 className="font-editorial text-lg font-semibold text-[#20251F]">
            Play a Friend
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Play a Friend dialog"
            className="text-[#65685F] hover:text-[#20251F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 border border-[#D6D2C5] bg-[#F5F2E9]">
          <button
            type="button"
            onClick={() => {
              setTab("create");
              setLocalError(null);
            }}
            className={cn(
              "py-2 text-xs font-semibold transition-colors",
              tab === "create"
                ? "bg-[#185440] text-[#FCFAF4]"
                : "text-[#65685F] hover:text-[#20251F]",
            )}
          >
            Create Room
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("join");
              setLocalError(null);
            }}
            className={cn(
              "py-2 text-xs font-semibold transition-colors",
              tab === "join"
                ? "bg-[#185440] text-[#FCFAF4]"
                : "text-[#65685F] hover:text-[#20251F]",
            )}
          >
            Join Room
          </button>
        </div>

        {tab === "create" ? (
          <div className="space-y-3 text-xs">
            <div className="border border-[#D6D2C5] bg-[#F5F2E9] p-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-[#65685F]">Your Team</span>
                <strong className="text-[#20251F]">
                  {userTeam ? userTeam.fullName : "Not selected"}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#65685F]">Setup</span>
                <strong className="text-[#20251F]">
                  {category} · {difficultyMode}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#65685F]">Match Type</span>
                <span className="text-[#65685F]">Unranked Friend Match</span>
              </div>
            </div>

            {!userTeam && (
              <p className="text-[#AB422B]">
                Select an IPL team on the homepage before creating a room.
              </p>
            )}
            {!categoryReady && (
              <p className="text-[#AB422B]">
                More questions are being added to {category}.
              </p>
            )}
            {errorMessage && <p className="text-[#AB422B]">{errorMessage}</p>}

            <button
              type="button"
              disabled={!canCreate}
              onClick={() => void onCreateRoom()}
              className={cn(
                "w-full py-2.5 text-xs font-semibold text-[#FCFAF4]",
                canCreate
                  ? "bg-[#185440] hover:opacity-95"
                  : "bg-[#185440]/50 cursor-not-allowed",
              )}
            >
              {isCreating ? "Creating Room..." : "Create Private Room"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleJoinSubmit} className="space-y-3 text-xs">
            <div>
              <label
                htmlFor="friend-room-code-input"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]"
              >
                6-Character Room Code
              </label>
              <input
                id="friend-room-code-input"
                type="text"
                maxLength={6}
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                }
                placeholder="e.g. K7M9P2"
                className="mt-1.5 w-full border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-2 text-center font-mono text-base font-bold tracking-[0.25em] text-[#20251F] uppercase focus:border-[#185440] focus:outline-none"
              />
            </div>

            {localError && <p className="text-[#AB422B]">{localError}</p>}

            <button
              type="submit"
              className="w-full bg-[#185440] py-2.5 text-xs font-semibold text-[#FCFAF4] hover:opacity-95"
            >
              Continue to Room
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
