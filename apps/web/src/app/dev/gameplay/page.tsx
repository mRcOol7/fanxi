"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { APP_NAME } from "@fanxi/shared";
import {
  CoinTossOverlay,
  type BatBowlChoice,
  type CoinSide,
} from "@/components/gameplay/CoinTossOverlay";
import {
  CricketGround,
  type GroundAnimationPreset,
  type PlaybackSpeed,
} from "@/components/gameplay/CricketGround";
import { DeliveryHistory } from "@/components/gameplay/DeliveryHistory";
import { InningsTransitionCard } from "@/components/gameplay/InningsTransitionCard";
import { MatchIntroCard } from "@/components/gameplay/MatchIntroCard";
import { MatchResultCard } from "@/components/gameplay/MatchResultCard";
import { QuestionCard } from "@/components/gameplay/QuestionCard";
import { ScoreboardBar } from "@/components/gameplay/ScoreboardBar";
import { StrategySelector } from "@/components/gameplay/StrategySelector";
import {
  PREVIEW_BASE_STATE,
  PREVIEW_DEMO_QUESTIONS,
  type GameplayPreviewState,
  type PreviewRole,
  type SimulatedOpponentOutcome,
} from "@/features/gameplay/previewFixtures";
import {
  RESULT_FIXTURES,
  type ResultPreviewKey,
} from "@/features/gameplay/resultFixtures";
import {
  calculatePublicDeliveryOutcome,
  type PublicStrategy,
  type ScoringPreview,
} from "@/utils/calculators";
import {
  getVibrationPreference,
  setVibrationPreference,
} from "@/services/haptics.service";
import { initAnonymousSession, savePlayerPreferences } from "@/services/player.service";
import { soundManager, type SoundEffectKey } from "@/services/sound.service";
import { cn } from "@/utils/cn";

type FlowScreen =
  | "opponent_found"
  | "toss_selection"
  | "coin_spin"
  | "toss_won"
  | "toss_lost"
  | "bat_bowl_selection"
  | "first_innings"
  | "active_delivery"
  | "innings_break"
  | "target_chase"
  | "super_over"
  | "match_result";

const RESULT_CONTROLS: Array<{ id: ResultPreviewKey; label: string }> = [
  { id: "win_by_runs", label: "Win by runs" },
  { id: "win_by_wickets", label: "Win by wickets" },
  { id: "defeat", label: "Defeat" },
  { id: "all_out", label: "All out" },
  { id: "super_over_win", label: "Super Over victory" },
  { id: "draw", label: "Draw" },
];

const FLOW_CONTROLS: Array<{ id: FlowScreen; label: string }> = [
  { id: "opponent_found", label: "Opponent Found" },
  { id: "toss_selection", label: "Toss Selection" },
  { id: "coin_spin", label: "Coin Spin" },
  { id: "toss_won", label: "Toss Won" },
  { id: "toss_lost", label: "Toss Lost" },
  { id: "bat_bowl_selection", label: "Bat/Bowl Selection" },
  { id: "first_innings", label: "First Innings" },
  { id: "active_delivery", label: "Active Delivery" },
  { id: "innings_break", label: "Innings Break" },
  { id: "target_chase", label: "Target Chase" },
  { id: "super_over", label: "Super Over" },
];

const AUTO_SEQUENCE_ORDER: readonly FlowScreen[] = [
  "opponent_found",
  "toss_selection",
  "coin_spin",
  "toss_won",
  "bat_bowl_selection",
  "first_innings",
  "active_delivery",
  "innings_break",
  "target_chase",
  "super_over",
];

const ANIMATION_CONTROLS: Array<{ id: GroundAnimationPreset; label: string }> = [
  { id: "idle", label: "Idle" },
  { id: "defensive", label: "Defensive" },
  { id: "balanced", label: "Balanced" },
  { id: "aggressive", label: "Aggressive" },
  { id: "bowling_delivery", label: "Bowling delivery" },
  { id: "dot", label: "Dot ball" },
  { id: "single", label: "Single" },
  { id: "double", label: "Double" },
  { id: "triple", label: "Triple" },
  { id: "four", label: "Four" },
  { id: "six", label: "Six" },
  { id: "wicket", label: "Wicket" },
];

function mapOutcomeToPreset(outcome: ScoringPreview): GroundAnimationPreset {
  if (outcome.isWicket) return "wicket";
  if (outcome.runs === 6) return "six";
  if (outcome.runs === 4) return "four";
  if (outcome.runs === 3) return "triple";
  if (outcome.runs === 2) return "double";
  if (outcome.runs === 1) return "single";
  return "dot";
}

export default function DevGameplayPreviewPage() {
  const [state, setState] = useState<GameplayPreviewState>(PREVIEW_BASE_STATE);
  const [flowScreen, setFlowScreen] = useState<FlowScreen>("active_delivery");
  const [resultKey, setResultKey] = useState<ResultPreviewKey>("win_by_runs");
  const [autoSequence, setAutoSequence] = useState(false);
  const [coinSide, setCoinSide] = useState<CoinSide>("heads");
  const [batBowlChoice, setBatBowlChoice] = useState<BatBowlChoice>("bat");

  const [animPreset, setAnimPreset] = useState<GroundAnimationPreset>("idle");
  const [animTrigger, setAnimTrigger] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [debugAnchors, setDebugAnchors] = useState(false);

  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);

  const pendingSettlementRef = useRef<{
    outcome: ScoringPreview;
    settled: boolean;
  } | null>(null);
  const opponentDelayRef = useRef<number>(0);

  const currentQuestion =
    PREVIEW_DEMO_QUESTIONS[state.questionIndex % PREVIEW_DEMO_QUESTIONS.length]!;
  const maxQuestionSeconds = state.isSuperOver
    ? 8
    : state.difficultyMode === "Advanced"
      ? 15
      : 10;

  useEffect(() => {
    soundManager.preload();
    setVibrationEnabled(getVibrationPreference());

    const handleGesture = () => {
      soundManager.unlock();
    };
    window.addEventListener("pointerdown", handleGesture, { once: true });
    window.addEventListener("keydown", handleGesture, { once: true });

    let active = true;
    initAnonymousSession()
      .then((res) => {
        if (!active) return;
        setCsrfToken(res.csrfToken);
        setSoundEnabled(res.preferences.soundEnabled);
        soundManager.setEnabled(res.preferences.soundEnabled);
      })
      .catch(() => {
        // Preview remains functional offline
      });

    return () => {
      active = false;
      window.removeEventListener("pointerdown", handleGesture);
      window.removeEventListener("keydown", handleGesture);
      window.clearTimeout(opponentDelayRef.current);
      soundManager.stopAll();
    };
  }, []);

  // Auto sequence cycling for match transitions
  useEffect(() => {
    if (!autoSequence) return;
    const timer = window.setInterval(() => {
      setFlowScreen((current) => {
        const idx = AUTO_SEQUENCE_ORDER.indexOf(current);
        const next = AUTO_SEQUENCE_ORDER[(idx + 1) % AUTO_SEQUENCE_ORDER.length]!;
        if (next === "coin_spin" || next === "active_delivery") {
          setAnimTrigger((k) => k + 1);
        }
        return next;
      });
    }, 2400);
    return () => window.clearInterval(timer);
  }, [autoSequence]);

  const startQuestionPhase = useCallback(
    (lockedStrategy: PublicStrategy, deductDefensive: boolean) => {
      setState((prev) => ({
        ...prev,
        selectedStrategy: lockedStrategy,
        defensiveLeft: deductDefensive
          ? Math.max(0, prev.defensiveLeft - 1)
          : prev.defensiveLeft,
        phase: "question_active",
        answerStatus: "thinking",
        questionTimerSeconds: prev.isSuperOver
          ? 8
          : prev.difficultyMode === "Advanced"
            ? 15
            : 10,
        lockedOptionIndex: null,
        opponentAnswered: false,
      }));
    },
    [],
  );

  // Strategy countdown (3s -> defaults to Balanced)
  useEffect(() => {
    if (flowScreen !== "active_delivery" || state.phase !== "strategy_selection") {
      return;
    }

    const interval = window.setInterval(() => {
      setState((prev) => {
        if (prev.phase !== "strategy_selection") return prev;
        if (prev.strategyTimerSeconds <= 1) {
          return {
            ...prev,
            selectedStrategy: "balanced",
            strategyTimerSeconds: 0,
            phase: "question_active",
            answerStatus: "thinking",
            questionTimerSeconds: prev.isSuperOver
              ? 8
              : prev.difficultyMode === "Advanced"
                ? 15
                : 10,
            lockedOptionIndex: null,
            opponentAnswered: false,
          };
        }
        return { ...prev, strategyTimerSeconds: prev.strategyTimerSeconds - 1 };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [flowScreen, state.phase]);

  const finalizeDelivery = useCallback(
    (
      userCorrect: boolean,
      opponentCorrect: boolean,
      strategy: PublicStrategy,
      role: PreviewRole,
      timedOut: boolean,
    ) => {
      const batterCorrect = role === "batting" ? userCorrect : opponentCorrect;
      const bowlerCorrect = role === "batting" ? opponentCorrect : userCorrect;
      const outcome = calculatePublicDeliveryOutcome(
        batterCorrect,
        bowlerCorrect,
        strategy,
      );

      pendingSettlementRef.current = { outcome, settled: false };
      setState((prev) => ({
        ...prev,
        phase: "delivery_result",
        answerStatus: timedOut ? "timeout" : "both_answered",
        opponentAnswered: prev.opponentOutcome !== "timeout",
        resultLabel: "",
        resultSummary: "",
      }));

      setAnimPreset(mapOutcomeToPreset(outcome));
      setAnimTrigger((k) => k + 1);
    },
    [],
  );

  // Question countdown (10s / 15s / 8s; timeout counts as incorrect)
  useEffect(() => {
    if (flowScreen !== "active_delivery" || state.phase !== "question_active") {
      return;
    }

    const interval = window.setInterval(() => {
      setState((prev) => {
        if (prev.phase !== "question_active") return prev;
        if (prev.questionTimerSeconds <= 1) {
          const oppCorrect = prev.opponentOutcome === "correct";
          const batterCorrect = prev.role === "batting" ? false : oppCorrect;
          const bowlerCorrect = prev.role === "batting" ? oppCorrect : false;
          const outcome = calculatePublicDeliveryOutcome(
            batterCorrect,
            bowlerCorrect,
            prev.selectedStrategy,
          );
          pendingSettlementRef.current = { outcome, settled: false };
          setAnimPreset(mapOutcomeToPreset(outcome));
          setAnimTrigger((k) => k + 1);
          return {
            ...prev,
            questionTimerSeconds: 0,
            phase: "delivery_result",
            answerStatus: "timeout",
            opponentAnswered: prev.opponentOutcome !== "timeout",
            resultLabel: "",
            resultSummary: "",
          };
        }
        return { ...prev, questionTimerSeconds: prev.questionTimerSeconds - 1 };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [flowScreen, state.phase]);

  // Play countdown tick during final 3 seconds of active question
  useEffect(() => {
    if (
      flowScreen === "active_delivery" &&
      state.phase === "question_active" &&
      state.questionTimerSeconds <= 3 &&
      state.questionTimerSeconds >= 1
    ) {
      soundManager.play("tick");
    }
  }, [flowScreen, state.phase, state.questionTimerSeconds]);

  const handleToggleSound = async () => {
    soundManager.unlock();
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundManager.setEnabled(next);
    if (csrfToken) {
      try {
        await savePlayerPreferences({ soundEnabled: next }, csrfToken);
      } catch {
        // Keep local mute state responsive
      }
    }
  };

  const handleToggleVibration = () => {
    const next = !vibrationEnabled;
    setVibrationEnabled(next);
    setVibrationPreference(next);
  };

  const handleSelectOption = (idx: number) => {
    if (state.phase !== "question_active" || state.lockedOptionIndex !== null) {
      return;
    }
    const userCorrect = idx === currentQuestion.correctIndex;
    const oppCorrect = state.opponentOutcome === "correct";

    setState((prev) => ({
      ...prev,
      phase: "answer_locked",
      answerStatus: "waiting_for_opponent",
      lockedOptionIndex: idx,
    }));

    window.clearTimeout(opponentDelayRef.current);
    opponentDelayRef.current = window.setTimeout(() => {
      finalizeDelivery(
        userCorrect,
        oppCorrect,
        state.selectedStrategy,
        state.role,
        false,
      );
    }, 650);
  };

  const handleContactOrImpact = useCallback(() => {
    const pending = pendingSettlementRef.current;
    if (!pending || pending.settled) return;
    pending.settled = true;

    const { outcome } = pending;
    setState((prev) => {
      const nextBalls = Math.min(6, prev.ballsBowled + 1);
      const nextDeliveries = prev.deliveries.map((d, i) =>
        i === prev.ballsBowled
          ? { ...d, label: outcome.isWicket ? "W" : String(outcome.runs) }
          : d,
      );
      return {
        ...prev,
        runs: prev.runs + outcome.runs,
        wickets: prev.wickets + (outcome.isWicket ? 1 : 0),
        ballsBowled: nextBalls,
        deliveries: nextDeliveries,
        resultLabel: outcome.label,
        resultSummary: outcome.explanation,
        answerStatus: "answer_revealed",
      };
    });
  }, []);

  const playNextDelivery = () => {
    window.clearTimeout(opponentDelayRef.current);
    pendingSettlementRef.current = null;
    setFlowScreen("active_delivery");
    setAnimPreset("idle");
    setState((prev) => {
      const shouldResetOver = prev.ballsBowled >= 6 || prev.wickets >= 2;
      return {
        ...prev,
        runs: shouldResetOver ? 0 : prev.runs,
        wickets: shouldResetOver ? 0 : prev.wickets,
        ballsBowled: shouldResetOver ? 0 : prev.ballsBowled,
        defensiveLeft: shouldResetOver
          ? prev.isSuperOver
            ? 1
            : 2
          : prev.defensiveLeft,
        deliveries: shouldResetOver ? PREVIEW_BASE_STATE.deliveries : prev.deliveries,
        phase: "strategy_selection",
        answerStatus: "thinking",
        strategyTimerSeconds: 3,
        questionIndex: (prev.questionIndex + 1) % PREVIEW_DEMO_QUESTIONS.length,
        lockedOptionIndex: null,
        opponentAnswered: false,
        resultLabel: "",
        resultSummary: "",
      };
    });
  };

  const resetPreview = () => {
    window.clearTimeout(opponentDelayRef.current);
    pendingSettlementRef.current = null;
    soundManager.stopAll();
    setAutoSequence(false);
    setFlowScreen("active_delivery");
    setAnimPreset("idle");
    setState(PREVIEW_BASE_STATE);
  };

  const selectFlowScreen = (screen: FlowScreen) => {
    setAutoSequence(false);
    setFlowScreen(screen);
    setAnimTrigger((k) => k + 1);

    if (screen === "super_over") {
      setState((prev) => ({
        ...prev,
        isSuperOver: true,
        defensiveLeft: 1,
        questionTimerSeconds: 8,
      }));
    } else if (screen === "target_chase") {
      setState((prev) => ({
        ...prev,
        isSuperOver: false,
        isChasing: true,
        target: 19,
        runs: 14,
      }));
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-3 py-3 sm:px-6 sm:py-5 space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D2C5] pb-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-medium text-[#20251F] hover:text-[#185440]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{APP_NAME}</span>
            </Link>
            <span className="border border-[#AB422B]/50 bg-[#FCFAF4] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#AB422B]">
              Dev Preview
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleSound()}
              aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
              className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#FCFAF4] px-2 py-1 text-xs text-[#20251F] hover:border-[#20251F]"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#185440]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#65685F]" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? "Sound" : "Muted"}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleVibration}
              className={cn(
                "border px-2 py-1 text-xs",
                vibrationEnabled
                  ? "border-[#185440] bg-[#FCFAF4] text-[#185440]"
                  : "border-[#D6D2C5] bg-[#FCFAF4] text-[#65685F]",
              )}
            >
              Haptics: {vibrationEnabled ? "On" : "Off"}
            </button>
            <button
              type="button"
              onClick={playNextDelivery}
              className="bg-[#185440] px-3 py-1 text-xs font-medium text-[#FCFAF4] hover:opacity-95"
            >
              Play Delivery
            </button>
            <button
              type="button"
              onClick={resetPreview}
              className="border border-[#D6D2C5] bg-[#FCFAF4] px-2.5 py-1 text-xs font-medium text-[#20251F] hover:border-[#20251F]"
            >
              Reset
            </button>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.div
            key={flowScreen}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            {flowScreen === "opponent_found" && (
              <MatchIntroCard
                userTeamId={state.userTeamId}
                opponentTeamId={state.opponentTeamId}
                category="Mixed"
                difficulty={state.difficultyMode}
                countdownSeconds={3}
              />
            )}

            {(flowScreen === "toss_selection" ||
              flowScreen === "coin_spin" ||
              flowScreen === "toss_won" ||
              flowScreen === "toss_lost" ||
              flowScreen === "bat_bowl_selection") && (
              <CoinTossOverlay
                phase={flowScreen}
                selectedSide={coinSide}
                revealedSide={
                  flowScreen === "toss_lost"
                    ? coinSide === "heads"
                      ? "tails"
                      : "heads"
                    : coinSide
                }
                selectionTimerSeconds={5}
                decisionTimerSeconds={10}
                selectedBatBowl={batBowlChoice}
                triggerKey={animTrigger}
                onSelectSide={setCoinSide}
                onSelectBatBowl={setBatBowlChoice}
              />
            )}

            {(flowScreen === "first_innings" ||
              flowScreen === "innings_break" ||
              flowScreen === "target_chase" ||
              flowScreen === "super_over") && (
              <InningsTransitionCard
                kind={flowScreen}
                battingTeamId={
                  flowScreen === "target_chase" || flowScreen === "super_over"
                    ? state.opponentTeamId
                    : state.userTeamId
                }
                bowlingTeamId={
                  flowScreen === "target_chase" || flowScreen === "super_over"
                    ? state.userTeamId
                    : state.opponentTeamId
                }
                firstInningsRuns={18}
                firstInningsWickets={1}
                firstInningsOvers="1.0"
                fours={2}
                sixes={1}
                target={19}
                countdownSeconds={5}
              />
            )}

            {flowScreen === "match_result" && (
              <MatchResultCard fixture={RESULT_FIXTURES[resultKey]} />
            )}

            {flowScreen === "active_delivery" && (
              <>
                <ScoreboardBar
                  userTeamId={state.userTeamId}
                  opponentTeamId={state.opponentTeamId}
                  role={state.role}
                  runs={state.runs}
                  wickets={state.wickets}
                  ballsBowled={state.ballsBowled}
                  target={state.target}
                />

                <CricketGround
                  preset={animPreset}
                  triggerKey={animTrigger}
                  playbackSpeed={playbackSpeed}
                  debugAnchors={debugAnchors}
                  vibrationEnabled={vibrationEnabled}
                  onContactOrImpact={handleContactOrImpact}
                />

                <DeliveryHistory
                  deliveries={state.deliveries}
                  latestBallIndex={state.ballsBowled - 1}
                />

                {state.answerStatus === "answer_revealed" && state.resultLabel && (
                  <div className="border border-[#D6D2C5] bg-[#FCFAF4] px-3 py-2 text-xs flex flex-wrap items-baseline justify-between gap-2">
                    <span
                      className={cn(
                        "font-editorial text-sm font-bold",
                        state.resultLabel.includes("WICKET")
                          ? "text-[#AB422B]"
                          : "text-[#185440]",
                      )}
                    >
                      {state.resultLabel}
                    </span>
                    <span className="text-[#65685F]">{state.resultSummary}</span>
                  </div>
                )}

                <StrategySelector
                  role={state.role}
                  selectedStrategy={state.selectedStrategy}
                  defensiveLeft={state.defensiveLeft}
                  timerSeconds={state.strategyTimerSeconds}
                  showTimer={state.phase === "strategy_selection"}
                  disabled={state.phase !== "strategy_selection"}
                  onSelectStrategy={(strategy) =>
                    startQuestionPhase(strategy, strategy === "defensive")
                  }
                />

                <QuestionCard
                  category={currentQuestion.category}
                  countdownSeconds={state.questionTimerSeconds}
                  maxCountdownSeconds={maxQuestionSeconds}
                  showTimer={state.phase === "question_active"}
                  questionText={currentQuestion.questionText}
                  options={currentQuestion.options}
                  correctIndex={currentQuestion.correctIndex}
                  explanation={currentQuestion.explanation}
                  phase={state.phase}
                  answerStatus={state.answerStatus}
                  lockedOptionIndex={state.lockedOptionIndex}
                  opponentAnswered={state.opponentAnswered}
                  resultSummary={state.resultSummary}
                  onSelectOption={handleSelectOption}
                />
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Dev-Only Preview Controls */}
        <section
          aria-label="Preview State and Animation Controls"
          className="border border-dashed border-[#65685F]/50 bg-[#FCFAF4] p-3 space-y-2.5 text-[11px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D2C5]/70 pb-2">
            <span className="font-semibold uppercase tracking-wider text-[#65685F]">
              Match Flow States
            </span>
            <button
              type="button"
              onClick={() => setAutoSequence((prev) => !prev)}
              className={cn(
                "border px-2.5 py-0.5 font-medium",
                autoSequence
                  ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                  : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
              )}
            >
              Auto Sequence: {autoSequence ? "On" : "Off"}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FLOW_CONTROLS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => selectFlowScreen(f.id)}
                className={cn(
                  "border px-2 py-0.5",
                  flowScreen === f.id
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#D6D2C5]/70 pt-2">
            <span className="font-semibold uppercase tracking-wider text-[#65685F] mr-1">
              Results:
            </span>
            {RESULT_CONTROLS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setAutoSequence(false);
                  setResultKey(r.id);
                  setFlowScreen("match_result");
                }}
                className={cn(
                  "border px-2 py-0.5",
                  flowScreen === "match_result" && resultKey === r.id
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#D6D2C5]/70 pt-2">
            <span className="font-semibold uppercase tracking-wider text-[#65685F] mr-1">
              Role:
            </span>
            {(["batting", "bowling"] as PreviewRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setState((prev) => ({ ...prev, role }))}
                className={cn(
                  "border px-2 py-0.5 capitalize",
                  state.role === role
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
                )}
              >
                {role}
              </button>
            ))}

            <span className="font-semibold uppercase tracking-wider text-[#65685F] ml-2 mr-1">
              Opp:
            </span>
            {(["correct", "wrong", "timeout"] as SimulatedOpponentOutcome[]).map(
              (opp) => (
                <button
                  key={opp}
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, opponentOutcome: opp }))
                  }
                  className={cn(
                    "border px-2 py-0.5 capitalize",
                    state.opponentOutcome === opp
                      ? "border-[#20251F] bg-[#20251F] text-[#FCFAF4]"
                      : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
                  )}
                >
                  {opp}
                </button>
              ),
            )}

            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  difficultyMode:
                    prev.difficultyMode === "Standard" ? "Advanced" : "Standard",
                }))
              }
              className="ml-auto border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-0.5 text-[#20251F]"
            >
              Timer: {state.isSuperOver ? "8s (SO)" : state.difficultyMode}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold uppercase tracking-wider text-[#65685F] mr-1">
              Anim:
            </span>
            {ANIMATION_CONTROLS.map((anim) => (
              <button
                key={anim.id}
                type="button"
                onClick={() => {
                  setFlowScreen("active_delivery");
                  setAnimPreset(anim.id);
                  setAnimTrigger((k) => k + 1);
                }}
                className={cn(
                  "border px-2 py-0.5",
                  animPreset === anim.id && flowScreen === "active_delivery"
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
                )}
              >
                {anim.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#D6D2C5]/70">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold uppercase tracking-wider text-[#65685F] mr-1">
                Speed:
              </span>
              {([0.25, 0.5, 1] as PlaybackSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={cn(
                    "border px-2 py-0.5 tabular-nums",
                    playbackSpeed === spd
                      ? "border-[#20251F] bg-[#20251F] text-[#FCFAF4]"
                      : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
                  )}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDebugAnchors((prev) => !prev)}
              className={cn(
                "border px-2.5 py-0.5 font-medium",
                debugAnchors
                  ? "border-[#AB422B] bg-[#AB422B] text-[#FCFAF4]"
                  : "border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]",
              )}
            >
              Debug Anchors: {debugAnchors ? "On" : "Off"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#D6D2C5]/70">
            <span className="font-semibold uppercase tracking-wider text-[#65685F] mr-1">
              Test Sounds:
            </span>
            {(
              [
                { key: "batHit", label: "bat-hit.wav" },
                { key: "wicket", label: "wicket.wav" },
                { key: "crowdSix", label: "crowd.wav" },
                { key: "tick", label: "tick.wav" },
                { key: "toss", label: "toss.wav" },
              ] as Array<{ key: SoundEffectKey; label: string }>
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                  soundManager.unlock();
                  soundManager.play(s.key);
                }}
                className="border border-[#D6D2C5] bg-[#F5F2E9] px-2 py-0.5 text-[#20251F] hover:border-[#185440]"
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
