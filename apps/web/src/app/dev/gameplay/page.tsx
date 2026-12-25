"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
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
import { QuestionCard } from "@/components/gameplay/QuestionCard";
import { ScoreboardBar } from "@/components/gameplay/ScoreboardBar";
import { StrategySelector } from "@/components/gameplay/StrategySelector";
import {
  PREVIEW_BASE_STATE,
  type GameplayPreviewState,
  type PreviewPhase,
  type PreviewRole,
} from "@/features/gameplay/previewFixtures";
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
  | "super_over";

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

const PHASE_CONTROLS: Array<{ id: PreviewPhase; label: string }> = [
  { id: "strategy_selection", label: "Strategy selection" },
  { id: "question_active", label: "Question active" },
  { id: "answer_locked", label: "Answer locked" },
  { id: "delivery_result", label: "Delivery result" },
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

export default function DevGameplayPreviewPage() {
  const [state, setState] = useState<GameplayPreviewState>({
    ...PREVIEW_BASE_STATE,
    userTeamId: "rcb",
    opponentTeamId: "csk",
  });
  const [flowScreen, setFlowScreen] = useState<FlowScreen>("active_delivery");
  const [autoSequence, setAutoSequence] = useState(false);
  const [coinSide, setCoinSide] = useState<CoinSide>("heads");
  const [batBowlChoice, setBatBowlChoice] = useState<BatBowlChoice>("bat");

  const [animPreset, setAnimPreset] = useState<GroundAnimationPreset>("idle");
  const [animTrigger, setAnimTrigger] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [debugAnchors, setDebugAnchors] = useState(false);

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

  const selectFlowScreen = (screen: FlowScreen) => {
    setAutoSequence(false);
    setFlowScreen(screen);
    setAnimTrigger((k) => k + 1);

    if (screen === "target_chase") {
      setState((prev) => ({
        ...prev,
        isChasing: true,
        target: 19,
        runs: 14,
      }));
    } else if (screen === "first_innings") {
      setState((prev) => ({
        ...prev,
        isChasing: false,
        target: null,
        runs: 0,
        wickets: 0,
        ballsBowled: 0,
      }));
    }
  };

  const replayCurrentScreen = () => {
    if (autoSequence) {
      setFlowScreen(AUTO_SEQUENCE_ORDER[0]!);
    }
    setAnimTrigger((k) => k + 1);
  };

  const setRole = (role: PreviewRole) => {
    setState((prev) => ({ ...prev, role }));
  };

  const toggleChasing = (isChasing: boolean) => {
    setState((prev) => ({
      ...prev,
      isChasing,
      target: isChasing ? 19 : null,
      runs: isChasing ? 14 : 12,
    }));
  };

  const setPhase = (phase: PreviewPhase) => {
    setFlowScreen("active_delivery");
    setState((prev) => ({
      ...prev,
      phase,
      lockedOptionIndex:
        phase === "answer_locked" || phase === "delivery_result" ? 0 : null,
      opponentAnswered:
        phase === "answer_locked" || phase === "delivery_result",
      questionTimerSeconds: phase === "delivery_result" ? 0 : 7,
    }));
    if (phase === "delivery_result") {
      setAnimPreset("four");
      setAnimTrigger((k) => k + 1);
    }
  };

  const triggerAnimation = (preset: GroundAnimationPreset) => {
    setFlowScreen("active_delivery");
    setAnimPreset(preset);
    setAnimTrigger((k) => k + 1);
  };

  return (
    <div className="min-h-screen bg-[#F5F2E9] text-[#20251F]">
      <div className="mx-auto max-w-[720px] px-3 py-3 sm:px-6 sm:py-5 space-y-3">
        {/* Compact Dev Preview Header */}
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
        </header>

        {/* Flow Views */}
        {flowScreen === "opponent_found" && (
          <MatchIntroCard
            userTeamId={state.userTeamId}
            opponentTeamId={state.opponentTeamId}
            category="Mixed"
            difficulty="Standard"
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
            revealedSide={flowScreen === "toss_lost" ? (coinSide === "heads" ? "tails" : "heads") : coinSide}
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
              flowScreen === "target_chase"
                ? state.opponentTeamId
                : state.userTeamId
            }
            bowlingTeamId={
              flowScreen === "target_chase"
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
            />

            <DeliveryHistory deliveries={state.deliveries} />

            {state.role === "batting" && (
              <StrategySelector
                selectedStrategy={state.selectedStrategy}
                defensiveLeft={state.defensiveLeft}
                timerSeconds={state.strategyTimerSeconds}
                showTimer={state.phase === "strategy_selection"}
                disabled={state.phase !== "strategy_selection"}
                onSelectStrategy={(selectedStrategy) =>
                  setState((prev) => ({ ...prev, selectedStrategy }))
                }
              />
            )}

            <QuestionCard
              category={state.category}
              countdownSeconds={state.questionTimerSeconds}
              showTimer={state.phase === "question_active"}
              questionText={state.questionText}
              options={state.options}
              phase={state.phase}
              lockedOptionIndex={state.lockedOptionIndex}
              opponentAnswered={state.opponentAnswered}
              resultSummary={state.resultSummary}
              onSelectOption={(idx) =>
                setState((prev) => ({
                  ...prev,
                  phase: "answer_locked",
                  lockedOptionIndex: idx,
                }))
              }
            />
          </>
        )}

        {/* Dev-Only Preview Controls */}
        <section
          aria-label="Preview State and Animation Controls"
          className="border border-dashed border-[#65685F]/50 bg-[#FCFAF4] p-3 space-y-2.5 text-[11px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D2C5]/70 pb-2">
            <span className="font-semibold uppercase tracking-wider text-[#65685F]">
              Match Flow States
            </span>
            <div className="flex items-center gap-2">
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
              <button
                type="button"
                onClick={replayCurrentScreen}
                className="border border-[#185440] bg-[#F5F2E9] px-2.5 py-0.5 font-medium text-[#185440] hover:bg-[#185440] hover:text-[#FCFAF4]"
              >
                Replay
              </button>
            </div>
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
              Mode:
            </span>
            {(["batting", "bowling"] as PreviewRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRole(role)}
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

            <button
              type="button"
              onClick={() => toggleChasing(!state.isChasing)}
              className={cn(
                "border px-2 py-0.5",
                state.isChasing
                  ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                  : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
              )}
            >
              Chasing: {state.isChasing ? "On" : "Off"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold uppercase tracking-wider text-[#65685F] mr-1">
              Phase:
            </span>
            {PHASE_CONTROLS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPhase(p.id)}
                className={cn(
                  "border px-2 py-0.5",
                  state.phase === p.id && flowScreen === "active_delivery"
                    ? "border-[#20251F] bg-[#20251F] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F]",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold uppercase tracking-wider text-[#65685F] mr-1">
              Animation:
            </span>
            {ANIMATION_CONTROLS.map((anim) => (
              <button
                key={anim.id}
                type="button"
                onClick={() => triggerAnimation(anim.id)}
                className={cn(
                  "border px-2 py-0.5",
                  animPreset === anim.id && flowScreen === "active_delivery"
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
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
        </section>
      </div>
    </div>
  );
}
