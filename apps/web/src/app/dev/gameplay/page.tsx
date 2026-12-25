"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { APP_NAME } from "@fanxi/shared";
import {
  CricketGround,
  type GroundAnimationPreset,
  type PlaybackSpeed,
} from "@/components/gameplay/CricketGround";
import { DeliveryHistory } from "@/components/gameplay/DeliveryHistory";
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
  { id: "toss", label: "Toss" },
];

export default function DevGameplayPreviewPage() {
  const [state, setState] = useState<GameplayPreviewState>(PREVIEW_BASE_STATE);
  const [animPreset, setAnimPreset] = useState<GroundAnimationPreset>("idle");
  const [animTrigger, setAnimTrigger] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [debugAnchors, setDebugAnchors] = useState(false);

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

        {/* 1. Scoreboard */}
        <ScoreboardBar
          userTeamId={state.userTeamId}
          opponentTeamId={state.opponentTeamId}
          role={state.role}
          runs={state.runs}
          wickets={state.wickets}
          ballsBowled={state.ballsBowled}
          target={state.target}
        />

        {/* 2. Cricket Ground */}
        <CricketGround
          preset={animPreset}
          triggerKey={animTrigger}
          playbackSpeed={playbackSpeed}
          debugAnchors={debugAnchors}
        />

        {/* 3. Delivery History */}
        <DeliveryHistory deliveries={state.deliveries} />

        {/* 4. Strategy Area (shown for batter) */}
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

        {/* 5. Question Area */}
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

        {/* Dev-Only State & Animation Controls (Preview Route Only) */}
        <section
          aria-label="Preview State and Animation Controls"
          className="border border-dashed border-[#65685F]/50 bg-[#FCFAF4] p-3 space-y-2.5 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-1.5">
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
                  state.phase === p.id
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
                  animPreset === anim.id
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

            <div className="flex items-center gap-2">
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

              <button
                type="button"
                onClick={() => triggerAnimation(animPreset)}
                className="border border-[#185440] bg-[#F5F2E9] px-2.5 py-0.5 font-medium text-[#185440] hover:bg-[#185440] hover:text-[#FCFAF4]"
              >
                Replay Delivery
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
