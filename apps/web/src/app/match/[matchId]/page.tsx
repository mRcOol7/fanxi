"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import {
  APP_NAME,
  SOCKET_EVENTS,
  type BatBowlChoice,
  type CoinSide,
  type MultiplayerMatchStatePayload,
  type PresenceSnapshot,
} from "@fanxi/shared";
import { CoinTossOverlay } from "@/components/gameplay/CoinTossOverlay";
import {
  CricketGround,
  type GroundAnimationPreset,
} from "@/components/gameplay/CricketGround";
import { DeliveryHistory } from "@/components/gameplay/DeliveryHistory";
import { InningsTransitionCard } from "@/components/gameplay/InningsTransitionCard";
import { MatchIntroCard } from "@/components/gameplay/MatchIntroCard";
import { QuestionCard } from "@/components/gameplay/QuestionCard";
import { ScoreboardBar } from "@/components/gameplay/ScoreboardBar";
import { SpriteAnimation } from "@/components/gameplay/SpriteAnimation";
import { StrategySelector } from "@/components/gameplay/StrategySelector";
import { TeamLogo } from "@/components/TeamLogo";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { SPRITE_SPECS } from "@/features/gameplay/assets";
import type { AnswerStatus, PreviewPhase } from "@/features/gameplay/previewFixtures";
import { initAnonymousSession, savePlayerPreferences } from "@/services/player.service";
import { createSocketClient, type FanXISocket } from "@/services/socket.service";
import { soundManager } from "@/services/sound.service";
import type { PublicStrategy } from "@/utils/calculators";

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
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [csrfToken, setCsrfToken] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<FanXISocket | null>(null);
  const serverOffsetMsRef = useRef<number>(0);
  const lastSoundDeliveryRef = useRef<string | null>(null);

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

        setSoundEnabled(session.preferences.soundEnabled);
        setCsrfToken(session.csrfToken);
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

  // Countdown tick sound during final 3 seconds of active question
  useEffect(() => {
    if (
      matchState?.phase === "QUESTION_ACTIVE" &&
      matchState.delivery?.question &&
      !matchState.delivery.youAnswered &&
      remainingSeconds > 0 &&
      remainingSeconds <= 3
    ) {
      soundManager.play(
        "tick",
        `tick:${matchState.delivery.question.deliveryId}:${remainingSeconds}`,
      );
    }
  }, [
    matchState?.phase,
    matchState?.delivery?.question?.deliveryId,
    matchState?.delivery?.youAnswered,
    remainingSeconds,
  ]);

  // Play outcome celebration/wicket sound once when reveal arrives
  useEffect(() => {
    const rev = matchState?.delivery?.reveal;
    const deliveryId = matchState?.delivery?.question?.deliveryId;
    if (
      matchState?.phase === "DELIVERY_RESULT" &&
      rev &&
      deliveryId &&
      lastSoundDeliveryRef.current !== deliveryId
    ) {
      lastSoundDeliveryRef.current = deliveryId;
      if (rev.isWicket) {
        soundManager.play("wicket", `wicket:${deliveryId}`);
      } else if (rev.runs === 6) {
        soundManager.play("crowdSix", `six:${deliveryId}`);
      } else if (rev.runs === 4) {
        soundManager.play("crowdFour", `four:${deliveryId}`);
      }
    }
  }, [matchState?.phase, matchState?.delivery]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundManager.setEnabled(next);
    if (csrfToken) {
      void savePlayerPreferences({ soundEnabled: next }, csrfToken).catch(() => {});
    }
  };

  const handleTossCall = (side: CoinSide) => {
    setSelectedSide(side);
    socketRef.current?.emit(SOCKET_EVENTS.TOSS_CALL, { matchId, side });
  };

  const handleTossDecision = (choice: BatBowlChoice) => {
    setSelectedBatBowl(choice);
    socketRef.current?.emit(SOCKET_EVENTS.TOSS_DECISION, { matchId, choice });
  };

  const handleSelectStrategy = (strategy: PublicStrategy) => {
    socketRef.current?.emit(SOCKET_EVENTS.SELECT_STRATEGY, { matchId, strategy });
  };

  const handleSelectOptionIndex = (idx: number) => {
    const q = matchState?.delivery?.question;
    const opt = q?.options[idx];
    if (!q || !opt) return;
    socketRef.current?.emit(SOCKET_EVENTS.SUBMIT_ANSWER, {
      matchId,
      deliveryId: q.deliveryId,
      optionTempId: opt.tempId,
    });
  };

  const handleLeaveMatch = () => {
    socketRef.current?.emit(SOCKET_EVENTS.LEAVE_MATCH, { matchId });
    router.push("/");
  };

  const deliveryBalls = useMemo(() => {
    const list = matchState?.innings?.deliveries ?? ["-", "-", "-", "-", "-", "-"];
    return list.map((label, i) => ({ ballNumber: i + 1, label }));
  }, [matchState?.innings?.deliveries]);

  const isCancelled = matchState?.phase === "CANCELLED";
  const isGameplayPhase =
    matchState?.phase === "STRATEGY_SELECTION" ||
    matchState?.phase === "QUESTION_ACTIVE" ||
    matchState?.phase === "DELIVERY_ANIMATING" ||
    matchState?.phase === "DELIVERY_RESULT";

  const opponentTeam = IPL_TEAMS.find(
    (t) => t.id === (matchState?.opponent.teamCode as TeamId),
  );

  // Map server state into QuestionCard props cleanly
  const questionCardProps = useMemo(() => {
    const d = matchState?.delivery;
    const q = d?.question;
    if (!d) return null;

    let phase: PreviewPhase = "strategy_selection";
    if (matchState?.phase === "QUESTION_ACTIVE") phase = "question_active";
    else if (matchState?.phase === "DELIVERY_ANIMATING") phase = "answer_locked";
    else if (matchState?.phase === "DELIVERY_RESULT") phase = "delivery_result";

    let answerStatus: AnswerStatus = "thinking";
    if (matchState?.phase === "DELIVERY_RESULT" && d.reveal) {
      answerStatus = "answer_revealed";
    } else if (matchState?.phase === "DELIVERY_ANIMATING") {
      answerStatus = d.youTimedOut ? "timeout" : "both_answered";
    } else if (d.youAnswered && d.opponentAnswered) {
      answerStatus = "both_answered";
    } else if (d.youAnswered && !d.opponentAnswered) {
      answerStatus = "waiting_for_opponent";
    } else if (d.youTimedOut) {
      answerStatus = "timeout";
    }

    const options = q ? q.options.map((o) => o.text) : [];
    const lockedOptionIndex =
      q && d.youLockedTempId
        ? q.options.findIndex((o) => o.tempId === d.youLockedTempId)
        : -1;
    const correctIndex =
      q && d.reveal
        ? q.options.findIndex((o) => o.tempId === d.reveal!.correctOptionTempId)
        : -1;

    return {
      category: q?.category ?? matchState?.category ?? "Mixed",
      countdownSeconds: remainingSeconds,
      maxCountdownSeconds: d.maxQuestionSeconds,
      showTimer: matchState?.phase === "QUESTION_ACTIVE",
      questionText: q?.questionText ?? "",
      options,
      correctIndex,
      explanation: d.reveal?.explanation ?? "",
      phase,
      answerStatus,
      lockedOptionIndex: lockedOptionIndex >= 0 ? lockedOptionIndex : null,
      opponentAnswered: d.opponentAnswered,
      resultSummary: d.reveal?.commentary ?? "",
    };
  }, [matchState, remainingSeconds]);

  const groundPreset: GroundAnimationPreset =
    matchState?.phase === "DELIVERY_ANIMATING" ||
    matchState?.phase === "DELIVERY_RESULT"
      ? (matchState.delivery?.outcomePreset ?? "idle")
      : "idle";

  const groundTriggerKey = matchState?.delivery?.animationStartAtMs ?? 0;

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-4 py-4 sm:px-6 sm:py-6 space-y-3">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          <button
            type="button"
            onClick={handleLeaveMatch}
            className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{APP_NAME}</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundEnabled ? "Mute sound" : "Unmute sound"}
              className="text-[#65685F] hover:text-[#20251F]"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <span className="text-[#65685F] tabular-nums">
              {presence ? `${presence.onlinePlayers} online` : "Connected"}
            </span>
          </div>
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
                  ballsBowled={matchState.innings.ballsBowled}
                  target={null}
                />

                <InningsTransitionCard
                  kind="first_innings"
                  battingTeamId={matchState.innings.battingTeamCode as TeamId}
                  bowlingTeamId={matchState.innings.bowlingTeamCode as TeamId}
                />
              </div>
            )}

            {matchState.phase === "INNINGS_BREAK" && matchState.innings && (
              <div className="space-y-4">
                <InningsTransitionCard
                  kind="innings_break"
                  battingTeamId={matchState.innings.battingTeamCode as TeamId}
                  bowlingTeamId={matchState.innings.bowlingTeamCode as TeamId}
                  firstInningsRuns={matchState.innings.runs}
                  firstInningsWickets={matchState.innings.wickets}
                  firstInningsOvers={
                    matchState.innings.ballsBowled === 6
                      ? "1.0"
                      : `0.${matchState.innings.ballsBowled}`
                  }
                  fours={
                    matchState.innings.localRole === "batting"
                      ? matchState.innings.youStats.fours
                      : matchState.innings.opponentStats.fours
                  }
                  sixes={
                    matchState.innings.localRole === "batting"
                      ? matchState.innings.youStats.sixes
                      : matchState.innings.opponentStats.sixes
                  }
                  target={matchState.innings.target ?? matchState.innings.runs + 1}
                  countdownSeconds={remainingSeconds}
                />
              </div>
            )}

            {matchState.phase === "SUPER_OVER_INTRO" && matchState.innings && (
              <div className="space-y-3">
                <div className="border border-[#AB422B]/50 bg-[#FCFAF4] px-4 py-2 text-center text-xs font-semibold uppercase tracking-wider text-[#AB422B]">
                  Super Over {matchState.innings.superOverRound} · Starting in{" "}
                  <span className="tabular-nums">{remainingSeconds}s</span>
                </div>
                <InningsTransitionCard
                  kind="super_over"
                  battingTeamId={matchState.innings.battingTeamCode as TeamId}
                  bowlingTeamId={matchState.innings.bowlingTeamCode as TeamId}
                />
              </div>
            )}

            {isGameplayPhase && matchState.innings && (
              <div className="space-y-3">
                {matchState.innings.superOverRound > 0 && (
                  <div className="border border-[#AB422B]/40 bg-[#FCFAF4] px-3 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[#AB422B]">
                    Super Over {matchState.innings.superOverRound} ·{" "}
                    {matchState.innings.number === 1 ? "1st" : "2nd"} Innings
                  </div>
                )}

                <ScoreboardBar
                  userTeamId={matchState.you.teamCode as TeamId}
                  opponentTeamId={matchState.opponent.teamCode as TeamId}
                  role={matchState.innings.localRole}
                  runs={matchState.innings.runs}
                  wickets={matchState.innings.wickets}
                  ballsBowled={matchState.innings.ballsBowled}
                  maxBalls={matchState.innings.maxBalls}
                  target={matchState.innings.target}
                />

                {matchState.innings.target !== null && (
                  <div className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-1.5 text-center text-xs text-[#65685F] tabular-nums">
                    {matchState.innings.runs >= matchState.innings.target
                      ? `Target achieved (${matchState.innings.target} runs).`
                      : `Need ${Math.max(0, matchState.innings.target - matchState.innings.runs)} ${
                          matchState.innings.target - matchState.innings.runs === 1
                            ? "run"
                            : "runs"
                        } from ${matchState.innings.ballsRemaining} ${
                          matchState.innings.ballsRemaining === 1 ? "ball" : "balls"
                        } · ${matchState.innings.wicketsRemaining} ${
                          matchState.innings.wicketsRemaining === 1
                            ? "wicket"
                            : "wickets"
                        } in hand`}
                  </div>
                )}

                <CricketGround
                  preset={groundPreset}
                  triggerKey={groundTriggerKey}
                />

                <DeliveryHistory
                  deliveries={deliveryBalls}
                  latestBallIndex={matchState.innings.ballsBowled - 1}
                />

                <StrategySelector
                  role={matchState.innings.localRole}
                  opponentShortName={opponentTeam?.shortName ?? matchState.opponent.teamCode}
                  selectedStrategy={
                    matchState.delivery?.selectedStrategy ?? "balanced"
                  }
                  defensiveLeft={matchState.innings.defensiveLeft}
                  timerSeconds={remainingSeconds}
                  showTimer={matchState.phase === "STRATEGY_SELECTION"}
                  disabled={matchState.phase !== "STRATEGY_SELECTION"}
                  onSelectStrategy={handleSelectStrategy}
                />

                {questionCardProps && (
                  <QuestionCard
                    {...questionCardProps}
                    onSelectOption={handleSelectOptionIndex}
                  />
                )}
              </div>
            )}

            {matchState.phase === "MATCH_FINISHED" && matchState.finalResult && (
              <section
                aria-label="Match Result"
                className="border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-4 text-center"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
                  {matchState.finalResult.outcomeType === "victory"
                    ? "Victory"
                    : matchState.finalResult.outcomeType === "defeat"
                      ? "Defeat"
                      : "Match Drawn"}
                </div>

                {matchState.finalResult.winnerTeamCode && (
                  <div className="flex justify-center">
                    <TeamLogo
                      team={
                        IPL_TEAMS.find(
                          (t) => t.id === (matchState.finalResult!.winnerTeamCode as TeamId),
                        ) ?? IPL_TEAMS[0]!
                      }
                      size="lg"
                      fallbackMode="monogram"
                    />
                  </div>
                )}

                <h1 className="font-editorial text-xl font-bold text-[#20251F]">
                  {matchState.finalResult.headline}
                </h1>

                <div className="space-y-1.5 border-y border-[#D6D2C5] py-3 text-xs text-[#20251F] tabular-nums">
                  {matchState.completedInnings.map((inn, idx) => (
                    <div
                      key={`${inn.label}-${idx}`}
                      className="flex items-center justify-between px-2"
                    >
                      <span className="text-[#65685F]">
                        {inn.label} ({inn.battingTeamCode})
                      </span>
                      <span className="font-semibold">
                        {inn.runs}/{inn.wickets} ({inn.overs} ov)
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-center gap-2 pt-1">
                  <Link
                    href="/play"
                    className="bg-[#185440] px-4 py-2 text-xs font-semibold text-[#FCFAF4]"
                  >
                    Play Again
                  </Link>
                  <Link
                    href="/"
                    className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-2 text-xs font-medium text-[#20251F]"
                  >
                    Home
                  </Link>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
