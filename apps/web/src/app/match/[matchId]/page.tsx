"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  APP_NAME,
  SOCKET_EVENTS,
  type BatBowlChoice,
  type CoinSide,
  type MultiplayerMatchStatePayload,
  type PresenceSnapshot,
} from "@fanxi/shared";
import { CoinTossOverlay } from "@/components/gameplay/CoinTossOverlay";
import { InningsTransitionCard } from "@/components/gameplay/InningsTransitionCard";
import { MatchIntroCard } from "@/components/gameplay/MatchIntroCard";
import { ScoreboardBar } from "@/components/gameplay/ScoreboardBar";
import { SpriteAnimation } from "@/components/gameplay/SpriteAnimation";
import type { TeamId } from "@/config/teams";
import { SPRITE_SPECS } from "@/features/gameplay/assets";
import { initAnonymousSession } from "@/services/player.service";
import { createSocketClient, type FanXISocket } from "@/services/socket.service";
import { soundManager } from "@/services/sound.service";

export default function MultiplayerMatchPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = use(params);
  const router = useRouter();

  const [matchState, setMatchState] = useState<MultiplayerMatchStatePayload | null>(
    null,
  );
  const [presence, setPresence] = useState<PresenceSnapshot | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [selectedSide, setSelectedSide] = useState<CoinSide>("heads");
  const [selectedBatBowl, setSelectedBatBowl] = useState<BatBowlChoice>("bat");
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<FanXISocket | null>(null);
  const serverOffsetMsRef = useRef<number>(0);

  useEffect(() => {
    soundManager.preload();
    const unlock = () => soundManager.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    let active = true;
    let heartbeatTimer = 0;

    async function setup() {
      try {
        const session = await initAnonymousSession();
        if (!active) return;

        soundManager.setEnabled(session.preferences.soundEnabled);

        const socket = createSocketClient();
        socketRef.current = socket;

        socket.on(SOCKET_EVENTS.ONLINE_COUNT_UPDATED, (snapshot) => {
          if (!active) return;
          setPresence(snapshot);
        });

        socket.on(SOCKET_EVENTS.CONNECTION_ACK, (ack) => {
          if (!active) return;
          if (!ack.authenticated) {
            setError("Session authentication failed. Please return to the homepage.");
            return;
          }
          socket.emit(SOCKET_EVENTS.JOIN_MATCH_ROOM, { matchId });
          socket.emit(SOCKET_EVENTS.MATCH_READY, { matchId });
        });

        socket.on(SOCKET_EVENTS.MATCH_STATE, (state) => {
          if (!active) return;
          serverOffsetMsRef.current = state.serverNowMs - Date.now();
          setMatchState(state);
          setError(null);
          if (state.toss?.calledSide) {
            setSelectedSide(state.toss.calledSide);
          }
          if (state.toss?.decision) {
            setSelectedBatBowl(state.toss.decision);
          }
        });

        socket.on(SOCKET_EVENTS.MATCH_ERROR, (err) => {
          if (!active) return;
          setError(err.message);
        });

        socket.on("connect_error", () => {
          if (!active) return;
          setError("Unable to connect to match room.");
        });

        socket.connect();

        heartbeatTimer = window.setInterval(() => {
          if (socket.connected) {
            socket.emit(SOCKET_EVENTS.PRESENCE_HEARTBEAT);
          }
        }, 15_000);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load match room.");
        }
      }
    }

    void setup();

    return () => {
      active = false;
      window.clearInterval(heartbeatTimer);
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [matchId]);

  useEffect(() => {
    const deadline = matchState?.phaseDeadlineAtMs;
    if (!deadline) {
      setRemainingSeconds(0);
      return;
    }

    const update = () => {
      const serverNow = Date.now() + serverOffsetMsRef.current;
      const secs = Math.max(0, Math.ceil((deadline - serverNow) / 1000));
      setRemainingSeconds(secs);
    };

    update();
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [matchState?.phaseDeadlineAtMs, matchState?.phase]);

  const handleTossCall = (side: CoinSide) => {
    setSelectedSide(side);
    socketRef.current?.emit(SOCKET_EVENTS.TOSS_CALL, { matchId, side });
  };

  const handleTossDecision = (choice: BatBowlChoice) => {
    setSelectedBatBowl(choice);
    socketRef.current?.emit(SOCKET_EVENTS.TOSS_DECISION, { matchId, choice });
  };

  const handleLeaveMatch = () => {
    socketRef.current?.emit(SOCKET_EVENTS.LEAVE_MATCH, { matchId });
    router.push("/");
  };

  const isCancelled = matchState?.phase === "CANCELLED";

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-4 py-4 sm:px-6 sm:py-6 space-y-4">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <button
            type="button"
            onClick={handleLeaveMatch}
            className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{APP_NAME}</span>
          </button>

          <span className="text-[#65685F] tabular-nums">
            {presence ? `${presence.onlinePlayers} online` : "Connected"}
          </span>
        </header>

        {(error || isCancelled) && (
          <section className="border border-[#AB422B]/50 bg-[#FCFAF4] p-5 text-center space-y-3">
            <p className="text-sm font-medium text-[#AB422B]">
              {matchState?.cancellationReason || error || "Match cancelled."}
            </p>
            <div className="flex items-center justify-center gap-2">
              <Link
                href="/play"
                className="bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4]"
              >
                Find Another Match
              </Link>
              <Link
                href="/"
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#20251F]"
              >
                Back to Homepage
              </Link>
            </div>
          </section>
        )}

        {!error && !isCancelled && !matchState && (
          <section className="border border-[#D6D2C5] bg-[#FCFAF4] p-6 text-center text-sm text-[#65685F]">
            Joining match room...
          </section>
        )}

        {!error && !isCancelled && matchState && (
          <>
            {(matchState.phase === "WAITING_FOR_PLAYERS" ||
              matchState.phase === "MATCH_INTRO") && (
              <div className="space-y-2">
                <MatchIntroCard
                  userTeamId={matchState.you.teamCode as TeamId}
                  opponentTeamId={matchState.opponent.teamCode as TeamId}
                  category={matchState.category}
                  difficulty={matchState.difficultyMode}
                  countdownSeconds={
                    matchState.phase === "MATCH_INTRO" ? remainingSeconds : 3
                  }
                />
                {matchState.phase === "WAITING_FOR_PLAYERS" && (
                  <p className="text-center text-xs text-[#65685F]">
                    Waiting for opponent to enter the match room...
                  </p>
                )}
              </div>
            )}

            {matchState.phase === "TOSS_CALL" && matchState.toss && (
              matchState.toss.youAreCaller ? (
                <CoinTossOverlay
                  phase="toss_selection"
                  selectedSide={selectedSide}
                  revealedSide="heads"
                  selectionTimerSeconds={remainingSeconds}
                  decisionTimerSeconds={10}
                  selectedBatBowl={selectedBatBowl}
                  triggerKey={1}
                  onSelectSide={handleTossCall}
                  onSelectBatBowl={handleTossDecision}
                />
              ) : (
                <section
                  aria-label="Coin Toss Waiting"
                  className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 space-y-4 text-center"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
                    <span>Coin Toss</span>
                    <span className="text-[#185440] tabular-nums">
                      {remainingSeconds}s
                    </span>
                  </div>
                  <div className="flex justify-center py-2">
                    <SpriteAnimation
                      src={SPRITE_SPECS.tossCoin.src}
                      frameCount={SPRITE_SPECS.tossCoin.frameCount}
                      frameDurationMs={SPRITE_SPECS.tossCoin.durationMs}
                      loop={false}
                      controlledFrame={0}
                      resetKey="toss-wait"
                      ariaLabel="Coin toss waiting"
                      className="h-20 w-20 sm:h-24 sm:w-24"
                    />
                  </div>
                  <p className="text-xs text-[#65685F]">
                    Waiting for {matchState.toss.callerTeamCode} to call Heads or Tails...
                  </p>
                </section>
              )
            )}

            {matchState.phase === "COIN_SPIN" && matchState.toss && (
              <CoinTossOverlay
                phase="coin_spin"
                selectedSide={matchState.toss.calledSide ?? selectedSide}
                revealedSide={matchState.toss.coinResult ?? "heads"}
                selectionTimerSeconds={0}
                decisionTimerSeconds={10}
                selectedBatBowl={selectedBatBowl}
                triggerKey={matchState.toss.animationStartAtMs ?? 1}
                onSelectSide={handleTossCall}
                onSelectBatBowl={handleTossDecision}
              />
            )}

            {matchState.phase === "BAT_BOWL_DECISION" && matchState.toss && (
              <CoinTossOverlay
                phase={
                  matchState.toss.youWonToss ? "bat_bowl_selection" : "toss_lost"
                }
                selectedSide={matchState.toss.calledSide ?? "heads"}
                revealedSide={matchState.toss.coinResult ?? "heads"}
                selectionTimerSeconds={0}
                decisionTimerSeconds={remainingSeconds}
                selectedBatBowl={selectedBatBowl}
                triggerKey={matchState.toss.animationStartAtMs ?? 2}
                onSelectSide={handleTossCall}
                onSelectBatBowl={handleTossDecision}
              />
            )}

            {matchState.phase === "FIRST_INNINGS_READY" && matchState.innings && (
              <div className="space-y-4">
                <ScoreboardBar
                  userTeamId={matchState.you.teamCode as TeamId}
                  opponentTeamId={matchState.opponent.teamCode as TeamId}
                  role={matchState.innings.localRole}
                  runs={matchState.innings.runs}
                  wickets={matchState.innings.wickets}
                  ballsBowled={0}
                  target={null}
                />

                <InningsTransitionCard
                  kind="first_innings"
                  battingTeamId={matchState.innings.battingTeamCode as TeamId}
                  bowlingTeamId={matchState.innings.bowlingTeamCode as TeamId}
                />

                <div className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 text-center space-y-3">
                  <p className="text-xs text-[#65685F]">
                    First innings ready ({matchState.category} ·{" "}
                    {matchState.difficultyMode}). Live question delivery begins in
                    Phase 8.3.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleLeaveMatch}
                      className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#20251F] hover:border-[#20251F]"
                    >
                      Leave Match
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
