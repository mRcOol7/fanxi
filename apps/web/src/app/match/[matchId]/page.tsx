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
  type MultiplayerRematchState,
  type PracticeTeamScorecard,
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
import { MatchResultCard } from "@/components/gameplay/MatchResultCard";
import { QuestionCard } from "@/components/gameplay/QuestionCard";
import { ReportQuestionModal } from "@/components/gameplay/ReportQuestionModal";
import { ScoreboardBar } from "@/components/gameplay/ScoreboardBar";
import { SpriteAnimation } from "@/components/gameplay/SpriteAnimation";
import { StrategySelector } from "@/components/gameplay/StrategySelector";
import { IPL_TEAMS, type TeamId } from "@/config/teams";
import { SPRITE_SPECS } from "@/features/gameplay/assets";
import type { AnswerStatus, PreviewPhase } from "@/features/gameplay/previewFixtures";
import type {
  MatchResultFixture,
  TeamScorecardRow,
} from "@/features/gameplay/resultFixtures";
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
  const [rematchState, setRematchState] = useState<MultiplayerRematchState | null>(null);
  const [rematchSeconds, setRematchSeconds] = useState<number>(0);
  const [localDisconnected, setLocalDisconnected] = useState<boolean>(false);
  const [localReconnectSeconds, setLocalReconnectSeconds] = useState<number>(15);
  const [opponentReconnectSeconds, setOpponentReconnectSeconds] = useState<number>(15);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);
  const [reportedDeliveryIds, setReportedDeliveryIds] = useState<
    Record<string, boolean>
  >({});
  const [reportTarget, setReportTarget] = useState<{
    deliveryId: string;
    questionText: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<FanXISocket | null>(null);
  const serverOffsetMsRef = useRef<number>(0);
  const lastSoundDeliveryRef = useRef<string | null>(null);
  const phaseRef = useRef<string | null>(null);
  phaseRef.current = matchState?.phase ?? null;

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
          setLocalDisconnected(false);
          socket.emit(SOCKET_EVENTS.JOIN_MATCH_ROOM, { matchId });
          socket.emit(SOCKET_EVENTS.MATCH_READY, { matchId });
        });

        socket.on("disconnect", () => {
          if (!active) return;
          const p = phaseRef.current;
          if (p && p !== "MATCH_FINISHED" && p !== "CANCELLED") {
            setLocalDisconnected(true);
            setLocalReconnectSeconds(15);
          }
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

        socket.on(SOCKET_EVENTS.REMATCH_STATE, (payload) => {
          if (!active || payload.matchId !== matchId) return;
          setRematchState(payload.rematch);
          if (payload.rematch.status === "accepted" && payload.rematch.newMatchId) {
            router.push(`/match/${payload.rematch.newMatchId}`);
          }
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

  useEffect(() => {
    const exp = rematchState?.expiresAtMs;
    if (!exp) {
      setRematchSeconds(0);
      return;
    }
    const update = () => {
      const serverNow = Date.now() + serverOffsetMsRef.current;
      setRematchSeconds(Math.max(0, Math.ceil((exp - serverNow) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [rematchState?.expiresAtMs, rematchState?.status]);

  useEffect(() => {
    if (!localDisconnected) return;
    const deadline = Date.now() + 15_000;
    const timer = window.setInterval(() => {
      const secs = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLocalReconnectSeconds(secs);
    }, 250);
    return () => window.clearInterval(timer);
  }, [localDisconnected]);

  useEffect(() => {
    const deadline = matchState?.connection?.opponentReconnectDeadlineAtMs;
    if (!deadline || matchState?.connection?.opponentConnected) {
      setOpponentReconnectSeconds(0);
      return;
    }
    const update = () => {
      const serverNow = Date.now() + serverOffsetMsRef.current;
      setOpponentReconnectSeconds(
        Math.max(0, Math.ceil((deadline - serverNow) / 1000)),
      );
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [
    matchState?.connection?.opponentConnected,
    matchState?.connection?.opponentReconnectDeadlineAtMs,
  ]);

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

  const handlePlayAgain = () => {
    if (!matchState) {
      router.push("/play");
      return;
    }
    router.push(
      `/play?category=${encodeURIComponent(matchState.category)}&difficulty=${encodeURIComponent(matchState.difficultyMode)}`,
    );
  };

  const handleRequestRematch = () => {
    socketRef.current?.emit(SOCKET_EVENTS.REMATCH_REQUEST, { matchId });
  };

  const handleRespondRematch = (accept: boolean) => {
    socketRef.current?.emit(SOCKET_EVENTS.REMATCH_RESPOND, { matchId, accept });
  };

  const handleCancelRematch = () => {
    socketRef.current?.emit(SOCKET_EVENTS.REMATCH_CANCEL, { matchId });
  };

  const resultFixture: MatchResultFixture | null = useMemo(() => {
    if (!matchState || matchState.phase !== "MATCH_FINISHED" || !matchState.finalResult) {
      return null;
    }
    const toRow = (row: PracticeTeamScorecard): TeamScorecardRow => ({
      teamId: row.teamCode as TeamId,
      runs: row.runs,
      ballsFaced: row.ballsFaced,
      wicketsLost: row.wicketsLost,
      wicketsTaken: row.wicketsTaken,
      fours: row.fours,
      sixes: row.sixes,
      dotBalls: row.dotBalls,
      strikeRate: row.strikeRate,
      bowlingEconomy: row.bowlingEconomy,
      correctAnswers: row.correctAnswers,
      incorrectAnswers: row.incorrectAnswers,
      timeouts: row.timeouts,
      accuracy: row.accuracy,
      strategies: row.strategies,
    });

    const normalInnings = matchState.completedInnings.filter(
      (i) => i.superOverRound === 0,
    );
    const superOverInnings = matchState.completedInnings.filter(
      (i) => i.superOverRound > 0,
    );

    const mapInnings = (inn: (typeof matchState.completedInnings)[number]) => ({
      label: inn.label,
      battingTeamId: inn.battingTeamCode as TeamId,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      balls: inn.balls.map((b) => ({
        ballNumber: b.ballNumber,
        overNotation: b.overNotation,
        questionText: b.questionText,
        strategy: b.strategy,
        userOutcome: b.userOutcome,
        opponentOutcome: b.opponentOutcome,
        correctAnswer: b.correctAnswer,
        explanation: b.explanation ?? "",
        resultLabel: b.resultLabel,
        updatedScore: b.updatedScore,
      })),
    });

    return {
      outcomeType: matchState.finalResult.outcomeType,
      winnerTeamId: matchState.finalResult.winnerTeamCode as TeamId | null,
      headline: matchState.finalResult.headline,
      userTeamId: matchState.you.teamCode as TeamId,
      opponentTeamId: matchState.opponent.teamCode as TeamId,
      innings: normalInnings.map(mapInnings),
      ...(superOverInnings.length > 0
        ? { superOverInnings: superOverInnings.map(mapInnings) }
        : {}),
      teamStats: [
        toRow(matchState.finalResult.teamStats[0]),
        toRow(matchState.finalResult.teamStats[1]),
      ],
      ...(matchState.finalResult.superOverStats
        ? {
            superOverStats: [
              toRow(matchState.finalResult.superOverStats[0]),
              toRow(matchState.finalResult.superOverStats[1]),
            ],
          }
        : {}),
    };
  }, [matchState]);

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

  const handleConfirmForfeit = () => {
    setShowLeaveConfirm(false);
    socketRef.current?.emit(SOCKET_EVENTS.FORFEIT_MATCH, { matchId });
  };

  const isActiveMatchPhase = Boolean(
    matchState &&
      matchState.phase !== "MATCH_FINISHED" &&
      matchState.phase !== "CANCELLED",
  );

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-4 py-4 sm:px-6 sm:py-6 space-y-3">
        <header className="flex items-center justify-between border-b border-[#D6D2C5] pb-3 text-xs">
          {isActiveMatchPhase ? (
            <button
              type="button"
              onClick={() => setShowLeaveConfirm(true)}
              className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#AB422B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{APP_NAME}</span>
            </button>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{APP_NAME}</span>
            </Link>
          )}

          <div className="flex items-center gap-3">
            {isActiveMatchPhase && (
              <button
                type="button"
                onClick={() => setShowLeaveConfirm(true)}
                className="text-[#65685F] hover:text-[#AB422B] underline decoration-[#D6D2C5] underline-offset-4"
              >
                Leave Match
              </button>
            )}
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

        {localDisconnected && isActiveMatchPhase && (
          <div
            role="status"
            className="border border-[#AB422B]/60 bg-[#FCFAF4] px-3 py-2 text-center text-xs text-[#AB422B]"
          >
            <div className="font-semibold">Connection lost. Reconnecting…</div>
            <div className="tabular-nums">
              Return within {localReconnectSeconds} seconds to continue.
            </div>
          </div>
        )}

        {!localDisconnected &&
          isActiveMatchPhase &&
          matchState?.connection &&
          !matchState.connection.opponentConnected && (
            <div
              role="status"
              className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-2 text-center text-xs text-[#65685F]"
            >
              Opponent disconnected. Waiting for reconnection…{" "}
              <strong className="text-[#20251F] tabular-nums">
                {opponentReconnectSeconds}s
              </strong>
            </div>
          )}

        {showLeaveConfirm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Leave match confirmation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/40 px-4"
          >
            <div className="w-full max-w-sm border border-[#D6D2C5] bg-[#FCFAF4] p-5 space-y-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-lg font-semibold text-[#20251F]">
                  Leave this match?
                </h2>
                <p className="text-xs text-[#65685F]">
                  Leaving will count as a loss. Your opponent will win.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLeaveConfirm(false)}
                  className="border border-[#185440] bg-[#185440] px-3.5 py-2 text-xs font-semibold text-[#FCFAF4]"
                >
                  Continue Playing
                </button>
                <button
                  type="button"
                  onClick={handleConfirmForfeit}
                  className="border border-[#AB422B] bg-[#F5F2E9] px-3.5 py-2 text-xs font-medium text-[#AB422B] hover:bg-[#AB422B] hover:text-[#FCFAF4]"
                >
                  Leave Match
                </button>
              </div>
            </div>
          </div>
        )}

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
                    isReported={Boolean(
                      matchState.delivery?.question?.deliveryId &&
                        reportedDeliveryIds[
                          matchState.delivery.question.deliveryId
                        ],
                    )}
                    onReportQuestion={
                      csrfToken && matchState.delivery?.question
                        ? () =>
                            setReportTarget({
                              deliveryId:
                                matchState.delivery!.question!.deliveryId,
                              questionText:
                                matchState.delivery!.question!.questionText,
                            })
                        : undefined
                    }
                  />
                )}
              </div>
            )}

            {matchState.phase === "MATCH_FINISHED" && resultFixture && (
              <div className="space-y-3">
                {matchState.matchType === "rematch" && (
                  <div className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-[#65685F]">
                    Unranked Rematch · {matchState.category} · {matchState.difficultyMode}
                  </div>
                )}

                {rematchState && rematchState.status !== "idle" && (
                  <section
                    aria-label="Rematch Status"
                    className="border border-[#185440]/50 bg-[#FCFAF4] p-3.5 text-center space-y-2"
                  >
                    {rematchState.status === "sent" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[#20251F]">
                          Rematch request sent to{" "}
                          <strong>{matchState.opponent.teamCode}</strong> (
                          <span className="tabular-nums">{rematchSeconds}s</span>)
                        </span>
                        <button
                          type="button"
                          onClick={handleCancelRematch}
                          className="border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-1 text-xs font-medium text-[#20251F]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {rematchState.status === "received" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[#20251F]">
                          <strong>{matchState.opponent.teamCode}</strong> challenged you to
                          an unranked rematch (
                          <span className="tabular-nums">{rematchSeconds}s</span>)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRespondRematch(true)}
                            className="bg-[#185440] px-3 py-1 text-xs font-semibold text-[#FCFAF4]"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondRematch(false)}
                            className="border border-[#AB422B] bg-[#F5F2E9] px-3 py-1 text-xs font-medium text-[#AB422B]"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    )}

                    {(rematchState.status === "declined" ||
                      rematchState.status === "expired" ||
                      rematchState.status === "accepted") && (
                      <p className="text-xs text-[#65685F]">
                        {rematchState.message}
                      </p>
                    )}
                  </section>
                )}

                <MatchResultCard
                  fixture={resultFixture}
                  isPractice={false}
                  isFriend={matchState.isFriendMatch}
                  isRematch={matchState.matchType === "rematch"}
                  ratingChanges={matchState.finalResult?.ratingChanges ?? null}
                  teamContribution={matchState.finalResult?.teamContribution ?? null}
                  youTeamCode={matchState.you.teamCode}
                  opponentTeamCode={matchState.opponent.teamCode}
                  matchId={matchState.matchId}
                  csrfToken={csrfToken}
                  onPlayAgain={handlePlayAgain}
                  onCreateNewRoom={() => router.push("/")}
                  onRematch={
                    rematchState?.status === "sent" ? undefined : handleRequestRematch
                  }
                />
              </div>
            )}
          </>
        )}
      </div>

      {reportTarget && csrfToken && (
        <ReportQuestionModal
          questionText={reportTarget.questionText}
          deliveryId={reportTarget.deliveryId}
          csrfToken={csrfToken}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => {
            setReportedDeliveryIds((prev) => ({
              ...prev,
              [reportTarget.deliveryId]: true,
            }));
          }}
        />
      )}
    </div>
  );
}
