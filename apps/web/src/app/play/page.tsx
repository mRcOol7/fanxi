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
import {
  DIFFICULTY_LEVELS,
  QUIZ_CATEGORIES,
  type DifficultyLevel,
  type QuizCategory,
} from "@/config/game";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { initAnonymousSession } from "@/services/player.service";
import { createSocketClient, type FanXISocket } from "@/services/socket.service";

const JOIN_ACK_TIMEOUT_MS = 4000;
const MAX_JOIN_ATTEMPTS = 2;

function normalizeCategoryParam(raw: string | null): QuizCategory {
  if (!raw) return "Mixed";
  const trimmed = raw.trim().toLowerCase();
  return (
    QUIZ_CATEGORIES.find((c) => c.toLowerCase() === trimmed) ?? "Mixed"
  );
}

function normalizeDifficultyParam(raw: string | null): DifficultyLevel {
  if (!raw) return "Standard";
  const trimmed = raw.trim().toLowerCase();
  return (
    DIFFICULTY_LEVELS.find((d) => d.toLowerCase() === trimmed) ?? "Standard"
  );
}

function PlayMatchmakingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCategory = normalizeCategoryParam(searchParams.get("category"));
  const initialDifficulty = normalizeDifficultyParam(searchParams.get("difficulty"));
  const initialTeam = searchParams.get("team")?.trim().toLowerCase() || null;

  const [category, setCategory] = useState<QuizCategory>(initialCategory);
  const [difficultyMode] = useState<DifficultyLevel>(initialDifficulty);
  const [attemptNonce, setAttemptNonce] = useState(0);
  const [userTeamCode, setUserTeamCode] = useState<string | null>(initialTeam);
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
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const socketRef = useRef<FanXISocket | null>(null);
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    let active = true;
    let heartbeatTimer = 0;
    let ackTimeoutTimer = 0;
    let localTickTimer = 0;
    let joined = false;
    let matched = false;
    let joinEmittedCount = 0;
    let joinedAtMs = 0;

    setLoading(true);
    setError(null);
    setQueueInfo(null);
    setMatchFound(null);
    setQueueStatus({
      elapsedSeconds: 0,
      ratingWindowLabel: "±200",
      showFallbackOptions: false,
    });

    const clearAckTimer = () => {
      if (ackTimeoutTimer) {
        window.clearTimeout(ackTimeoutTimer);
        ackTimeoutTimer = 0;
      }
    };

    const emitJoinQueueWithTimeout = (socket: FanXISocket) => {
      if (!active || joined || matched || !socket.connected) return;
      if (joinEmittedCount >= MAX_JOIN_ATTEMPTS) {
        setError("Matchmaking server did not confirm queue entry. Please retry.");
        setLoading(false);
        return;
      }
      joinEmittedCount += 1;
      socket.emit(SOCKET_EVENTS.JOIN_QUEUE, {
        category,
        difficultyMode,
      });

      clearAckTimer();
      ackTimeoutTimer = window.setTimeout(() => {
        if (!active || joined || matched) return;
        if (joinEmittedCount < MAX_JOIN_ATTEMPTS && socket.connected) {
          emitJoinQueueWithTimeout(socket);
        } else {
          setError("Matchmaking queue acknowledgement timed out. Please retry.");
          setLoading(false);
        }
      }, JOIN_ACK_TIMEOUT_MS);
    };

    async function setup() {
      try {
        let retriedAuth = false;
        const sessionPromise = initAnonymousSession()
          .then((session) => {
            if (!active) return session;
            setCsrfToken(session.csrfToken);
            if (session.stats.selectedTeamCode) {
              setUserTeamCode(session.stats.selectedTeamCode);
            }
            return session;
          })
          .catch(() => null);

        const socket = createSocketClient();
        socketRef.current = socket;

        // Register all listeners BEFORE calling socket.connect()
        socket.on(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, (snapshot) => {
          if (!active) return;
          setPresence(snapshot);
        });

        socket.on(SOCKET_EVENTS.CONNECTION_ACK, async (ack) => {
          if (!active) return;
          if (!ack.authenticated) {
            if (!retriedAuth) {
              retriedAuth = true;
              const session = await sessionPromise;
              if (!active) return;
              if (session?.stats.selectedTeamCode) {
                socket.disconnect().connect();
                return;
              }
            }
            clearAckTimer();
            setError("Session could not be authenticated for matchmaking. Please retry.");
            setLoading(false);
            return;
          }
          if (!joined && !matched && joinEmittedCount === 0) {
            emitJoinQueueWithTimeout(socket);
          }
        });

        socket.on(SOCKET_EVENTS.QUEUE_JOINED, (info) => {
          if (!active) return;
          clearAckTimer();
          joined = true;
          joinedAtMs = Date.now();
          setQueueInfo(info);
          setError(null);
          setLoading(false);

          if (!localTickTimer) {
            localTickTimer = window.setInterval(() => {
              if (!active || !joined || matched) return;
              const secs = Math.max(0, Math.floor((Date.now() - joinedAtMs) / 1000));
              const ratingWindowLabel =
                secs < 5 ? "±200" : secs < 10 ? "±400" : "Any rating";
              setQueueStatus((prev) => ({
                elapsedSeconds: Math.max(prev.elapsedSeconds, secs),
                ratingWindowLabel,
                showFallbackOptions: prev.showFallbackOptions || secs >= 20,
              }));
            }, 1000);
          }
        });

        socket.on(SOCKET_EVENTS.QUEUE_STATUS, (status) => {
          if (!active || !joined || matched) return;
          setQueueStatus((prev) => ({
            elapsedSeconds: prev.elapsedSeconds,
            ratingWindowLabel: status.ratingWindowLabel,
            showFallbackOptions: prev.showFallbackOptions || status.showFallbackOptions,
          }));
        });

        socket.on(SOCKET_EVENTS.MATCH_FOUND, (payload) => {
          if (!active) return;
          clearAckTimer();
          matched = true;
          joined = false;
          setMatchFound(payload);
          setError(null);
          setLoading(false);
          routerRef.current.push(`/match/${payload.matchId}`);
        });

        socket.on(SOCKET_EVENTS.MATCH_CANCELLED, () => {
          if (!active) return;
          clearAckTimer();
          matched = false;
          joined = false;
          setMatchFound(null);
          routerRef.current.push("/");
        });

        socket.on(SOCKET_EVENTS.MATCHMAKING_ERROR, (err) => {
          if (!active) return;
          clearAckTimer();
          setError(err.message);
          setLoading(false);
        });

        socket.on("connect_error", () => {
          if (!active) return;
          clearAckTimer();
          setError("Unable to reach matchmaking server. Check your connection and retry.");
          setLoading(false);
        });

        socket.on("disconnect", (reason) => {
          if (!active) return;
          clearAckTimer();
          if (reason === "io server disconnect" || (!joined && !matched)) {
            setError("Disconnected from matchmaking server. Please retry.");
            setLoading(false);
          } else {
            // Unexpected drop while searching; reset join state for safe reconnect
            joined = false;
            joinEmittedCount = 0;
            setQueueInfo(null);
            setLoading(true);
          }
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
      clearAckTimer();
      window.clearInterval(heartbeatTimer);
      window.clearInterval(localTickTimer);
      if (socketRef.current) {
        if (joined && !matched && socketRef.current.connected) {
          socketRef.current.emit(SOCKET_EVENTS.LEAVE_QUEUE);
        }
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [category, difficultyMode, attemptNonce]);

  const handleCancel = () => {
    socketRef.current?.emit(SOCKET_EVENTS.LEAVE_QUEUE);
    router.push("/");
  };

  const handleRetry = () => {
    setAttemptNonce((n) => n + 1);
  };

  const handleSwitchToMixed = () => {
    socketRef.current?.emit(SOCKET_EVENTS.LEAVE_QUEUE);
    setFallbackDismissed(false);
    setQueueStatus({
      elapsedSeconds: 0,
      ratingWindowLabel: "±200",
      showFallbackOptions: false,
    });
    if (category === "Mixed") {
      setAttemptNonce((n) => n + 1);
    } else {
      setCategory("Mixed");
    }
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
      <div className="mx-auto w-full max-w-[1440px] px-[3%] py-4 sm:px-[4%] sm:py-6 xl:px-[5%] space-y-5">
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
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleRetry}
                className="bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4]"
              >
                Retry
              </button>
              <Link
                href="/"
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#20251F]"
              >
                Back to Homepage
              </Link>
            </div>
          </div>
        )}

        {!error && matchFound && (
          <section
            aria-label="Match Found"
            className="mx-auto max-w-[780px] border border-[#D6D2C5] bg-[#FCFAF4] p-5 sm:p-6 space-y-5 text-center"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span className="inline-flex items-center gap-2 text-[#185440]">
                <span className="h-2 w-2 rounded-full bg-[#185440]" />
                Opponent Found
              </span>
              <span className="text-[#65685F]">
                {matchFound.category} · {matchFound.difficultyMode}
              </span>
            </div>

            <div className="flex items-center justify-center gap-6 sm:gap-12 py-2">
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
                        Opponent · {oppTeam.fullName}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>

            <p className="text-xs text-[#65685F]">
              Entering match room...
            </p>
          </section>
        )}

        {!error && !matchFound && (
          <section
            aria-label="Matchmaking Queue"
            className="mx-auto max-w-[780px] border border-[#D6D2C5] bg-[#FCFAF4] p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#D6D2C5]/70 pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#185440]">
                <span className="h-2 w-2 rounded-full bg-[#185440] animate-pulse" />
                <span>
                  {queueInfo ? "Searching for a rival fan" : "Joining matchmaking queue"}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#20251F] tabular-nums">
                {queueInfo ? `${queueStatus.elapsedSeconds}s elapsed` : "—"}
              </span>
            </div>

            {/* Subtle cricket pitch crease pulse */}
            <div className="h-1 w-full overflow-hidden bg-[#EAE5D7]">
              <div className="h-full w-1/3 bg-[#185440] animate-pulse" />
            </div>

            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
              {userTeam && (
                <div className="flex items-center gap-3.5 text-left">
                  <TeamLogo team={userTeam} size="lg" fallbackMode="monogram" />
                  <div>
                    <div className="font-editorial text-xl font-semibold text-[#20251F]">
                      {userTeam.fullName}
                    </div>
                    <div className="mt-0.5 text-xs text-[#65685F]">
                      {category} · {difficultyMode} · Rating window{" "}
                      <strong className="text-[#20251F]">
                        {queueStatus.ratingWindowLabel}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="text-center sm:text-right text-xs text-[#65685F] tabular-nums space-y-0.5">
                <div>
                  {loading
                    ? "Connecting to queue..."
                    : `${presence?.onlinePlayers ?? 1} online · ${presence?.searchingPlayers ?? 1} searching`}
                </div>
                <div>
                  Your rating:{" "}
                  <strong className="text-[#20251F]">{queueInfo?.rating ?? 1200}</strong>
                </div>
              </div>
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
        <main className="mx-auto flex min-h-screen w-full max-w-[1440px] items-center justify-center bg-[#F5F2E9] px-[3%] text-sm text-[#65685F]">
          Connecting to matchmaking...
        </main>
      }
    >
      <PlayMatchmakingContent />
    </Suspense>
  );
}
