"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  APP_NAME,
  SOCKET_EVENTS,
  type MatchFoundPayload,
  type PresenceSnapshot,
  type QueueJoinedPayload,
  type QueueStatusPayload,
} from "@fanxi/shared";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { initAnonymousSession } from "@/services/player.service";
import { createSocketClient, type FanXISocket } from "@/services/socket.service";

function PlayMatchmakingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCategory = searchParams.get("category") || "Mixed";
  const initialDifficulty =
    searchParams.get("difficulty") === "Advanced" ? "Advanced" : "Standard";

  const [category, setCategory] = useState(initialCategory);
  const [difficultyMode] = useState<"Standard" | "Advanced">(initialDifficulty);
  const [userTeamCode, setUserTeamCode] = useState<string | null>(null);
  const [presence, setPresence] = useState<PresenceSnapshot | null>(null);
  const [queueInfo, setQueueInfo] = useState<QueueJoinedPayload | null>(null);
  const [queueStatus, setQueueStatus] = useState<QueueStatusPayload>({
    elapsedSeconds: 0,
    ratingWindowLabel: "±200",
    showFallbackOptions: false,
  });
  const [fallbackDismissed, setFallbackDismissed] = useState(false);
  const [matchFound, setMatchFound] = useState<MatchFoundPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const socketRef = useRef<FanXISocket | null>(null);

  useEffect(() => {
    let active = true;
    let heartbeatTimer = 0;

    async function setup() {
      try {
        const session = await initAnonymousSession();
        if (!active) return;

        if (!session.stats.selectedTeamCode) {
          setError("Please select your IPL team on the homepage before matchmaking.");
          setLoading(false);
          return;
        }
        setUserTeamCode(session.stats.selectedTeamCode);

        const socket = createSocketClient();
        socketRef.current = socket;

        socket.on(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, (snapshot) => {
          setPresence(snapshot);
        });

        socket.on(SOCKET_EVENTS.QUEUE_JOINED, (joined) => {
          setQueueInfo(joined);
          setError(null);
          setLoading(false);
        });

        socket.on(SOCKET_EVENTS.QUEUE_STATUS, (status) => {
          setQueueStatus(status);
        });

        socket.on(SOCKET_EVENTS.MATCH_FOUND, (payload) => {
          setMatchFound(payload);
          setLoading(false);
        });

        socket.on(SOCKET_EVENTS.MATCH_CANCELLED, () => {
          setMatchFound(null);
          router.push("/");
        });

        socket.on(SOCKET_EVENTS.MATCHMAKING_ERROR, (err) => {
          setError(err.message);
          setLoading(false);
        });

        socket.on("connect", () => {
          socket.emit(SOCKET_EVENTS.JOIN_QUEUE, {
            category,
            difficultyMode,
          });
        });

        socket.connect();

        heartbeatTimer = window.setInterval(() => {
          if (socket.connected) {
            socket.emit(SOCKET_EVENTS.PRESENCE_HEARTBEAT);
          }
        }, 15_000);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not connect to matchmaking.");
          setLoading(false);
        }
      }
    }

    void setup();

    return () => {
      active = false;
      window.clearInterval(heartbeatTimer);
      if (socketRef.current) {
        socketRef.current.emit(SOCKET_EVENTS.LEAVE_QUEUE);
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [category, difficultyMode, router]);

  const handleCancel = () => {
    socketRef.current?.emit(SOCKET_EVENTS.LEAVE_QUEUE);
    router.push("/");
  };

  const handleSwitchToMixed = () => {
    socketRef.current?.emit(SOCKET_EVENTS.LEAVE_QUEUE);
    setFallbackDismissed(false);
    setQueueStatus({
      elapsedSeconds: 0,
      ratingWindowLabel: "±200",
      showFallbackOptions: false,
    });
    setCategory("Mixed");
  };

  const handleReleaseMatch = () => {
    if (!matchFound) return;
    socketRef.current?.emit(SOCKET_EVENTS.DEV_RELEASE_MATCH, {
      matchId: matchFound.matchId,
    });
  };

  const userTeam = IPL_TEAMS.find((t) => t.id === (userTeamCode as TeamId));

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-4 py-4 sm:px-6 sm:py-6 space-y-4">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <Link
            href="/"
            onClick={() => socketRef.current?.emit(SOCKET_EVENTS.LEAVE_QUEUE)}
            className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{APP_NAME}</span>
          </Link>

          <span className="text-[#65685F] tabular-nums">
            {presence ? `${presence.onlinePlayers} online` : "Connecting..."}
          </span>
        </header>

        {error && (
          <div className="border border-[#AB422B]/50 bg-[#FCFAF4] p-5 text-center space-y-3">
            <p className="text-sm font-medium text-[#AB422B]">{error}</p>
            <Link
              href="/"
              className="inline-block bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4]"
            >
              Back to Homepage
            </Link>
          </div>
        )}

        {!error && matchFound && (
          <section
            aria-label="Match Found"
            className="border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-5 text-center"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span className="text-[#185440]">Opponent Found</span>
              <span className="text-[#65685F]">
                {matchFound.category} · {matchFound.difficultyMode}
              </span>
            </div>

            <div className="flex items-center justify-center gap-6 sm:gap-10 py-2">
              {(() => {
                const youTeam =
                  IPL_TEAMS.find((t) => t.id === (matchFound.you.teamCode as TeamId)) ??
                  IPL_TEAMS[0]!;
                const oppTeam =
                  IPL_TEAMS.find(
                    (t) => t.id === (matchFound.opponent.teamCode as TeamId),
                  ) ?? IPL_TEAMS[1]!;

                return (
                  <>
                    <div className="flex flex-col items-center gap-1.5">
                      <TeamLogo team={youTeam} size="lg" fallbackMode="monogram" />
                      <span className="text-sm font-bold text-[#20251F]">
                        {youTeam.shortName}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#185440]">
                        You · {matchFound.you.rating}
                      </span>
                    </div>

                    <span className="font-editorial text-xl font-semibold text-[#65685F]">
                      vs
                    </span>

                    <div className="flex flex-col items-center gap-1.5">
                      <TeamLogo team={oppTeam} size="lg" fallbackMode="monogram" />
                      <span className="text-sm font-bold text-[#20251F]">
                        {oppTeam.shortName}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#65685F]">
                        Opponent · {matchFound.opponent.rating}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>

            <p className="text-xs text-[#65685F]">
              Match reserved ({matchFound.matchId.slice(0, 14)}…). Real-time multiplayer
              gameplay begins in Phase 8.2.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#D6D2C5] pt-4">
              <button
                type="button"
                onClick={handleReleaseMatch}
                className="border border-[#AB422B] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#AB422B] hover:bg-[#AB422B] hover:text-[#FCFAF4]"
              >
                Release Match (Dev Reset)
              </button>
              <Link
                href="/"
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#20251F]"
              >
                Home
              </Link>
            </div>
          </section>
        )}

        {!error && !matchFound && (
          <section
            aria-label="Matchmaking Queue"
            className="border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-5 text-center"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
              <span className="text-[#185440]">Searching for a rival fan</span>
              <span className="tabular-nums">{queueStatus.elapsedSeconds}s</span>
            </div>

            {userTeam && (
              <div className="flex flex-col items-center gap-2 py-2">
                <TeamLogo team={userTeam} size="lg" fallbackMode="monogram" />
                <div className="font-editorial text-xl font-semibold text-[#20251F]">
                  {userTeam.fullName}
                </div>
                <div className="text-xs text-[#65685F]">
                  {category} · {difficultyMode} · Rating window{" "}
                  <strong className="text-[#20251F]">
                    {queueStatus.ratingWindowLabel}
                  </strong>
                </div>
              </div>
            )}

            <div className="text-xs text-[#65685F] tabular-nums">
              {loading
                ? "Joining queue..."
                : `${presence?.onlinePlayers ?? 1} online · ${presence?.searchingPlayers ?? 1} searching · Your rating ${queueInfo?.rating ?? 1200}`}
            </div>

            {queueStatus.showFallbackOptions && !fallbackDismissed && (
              <div className="border-t border-[#D6D2C5] pt-4 space-y-2.5">
                <p className="text-xs text-[#65685F]">
                  No rival fan found yet. What would you like to do?
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setFallbackDismissed(true)}
                    className="border border-[#185440] bg-[#185440] px-3 py-2 text-xs font-medium text-[#FCFAF4]"
                  >
                    Continue waiting
                  </button>
                  {category !== "Mixed" && (
                    <button
                      type="button"
                      onClick={handleSwitchToMixed}
                      className="border border-[#185440] bg-[#F5F2E9] px-3 py-2 text-xs font-medium text-[#185440]"
                    >
                      Switch to Mixed category
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-2 text-xs font-medium text-[#20251F]"
                  >
                    Play Practice
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-[#D6D2C5] pt-4">
              <button
                type="button"
                onClick={handleCancel}
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-5 py-2 text-xs font-medium text-[#20251F] hover:border-[#20251F]"
              >
                Cancel
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default function PlayMatchmakingPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen max-w-[720px] items-center justify-center bg-[#F5F2E9] px-4 text-sm text-[#65685F]">
          Connecting to matchmaking...
        </main>
      }
    >
      <PlayMatchmakingContent />
    </Suspense>
  );
}
