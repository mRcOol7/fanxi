"use client";

import { useState } from "react";
import { TUTORIAL_STEPS } from "@/config/tutorial";
import {
  calculatePublicDeliveryOutcome,
  type PublicStrategy,
} from "@/utils/calculators";
import { cn } from "@/utils/cn";

interface GuidedTutorialProps {
  tutorialCompleted: boolean;
  onComplete: () => Promise<void> | void;
}

export function GuidedTutorial({
  tutorialCompleted,
  onComplete,
}: GuidedTutorialProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedStrategy, setSelectedStrategy] = useState<PublicStrategy>("balanced");
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(false);

  const step = TUTORIAL_STEPS[stepIndex]!;
  const isLastStep = stepIndex === TUTORIAL_STEPS.length - 1;

  const resetStepInteraction = () => {
    setSelectedStrategy("balanced");
    setSelectedAnswer(null);
  };

  const handleNext = async () => {
    if (isLastStep) {
      await onComplete();
      return;
    }
    setStepIndex((prev) => prev + 1);
    resetStepInteraction();
  };

  const handleBack = () => {
    if (stepIndex === 0) return;
    setStepIndex((prev) => prev - 1);
    resetStepInteraction();
  };

  const handleReplay = () => {
    setSkipped(false);
    setStepIndex(0);
    resetStepInteraction();
  };

  if (skipped) {
    return (
      <div className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="text-[#65685F]">
          Tutorial skipped. You can replay it whenever you like.
        </span>
        <button
          type="button"
          onClick={handleReplay}
          className="border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-1.5 font-medium text-[#20251F] hover:border-[#20251F]"
        >
          Replay Tutorial
        </button>
      </div>
    );
  }

  const questionAnswered = selectedAnswer !== null;
  const userCorrect =
    step.question && selectedAnswer === step.question.correctAnswer;

  const demoOutcome =
    step.question && questionAnswered
      ? step.role === "batting"
        ? calculatePublicDeliveryOutcome(
            Boolean(userCorrect),
            Boolean(step.simulatedOpponentCorrect),
            selectedStrategy,
          )
        : calculatePublicDeliveryOutcome(
            Boolean(step.simulatedOpponentCorrect),
            Boolean(userCorrect),
            "aggressive",
          )
      : null;

  return (
    <div className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6D2C5] pb-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#185440]">
            Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
            {tutorialCompleted ? " · Completed" : ""}
          </span>
          <h3 className="font-editorial text-lg font-semibold text-[#20251F]">
            {step.title}
          </h3>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={handleReplay}
            className="text-[#65685F] hover:text-[#20251F]"
          >
            Replay
          </button>
          <button
            type="button"
            onClick={() => setSkipped(true)}
            className="text-[#65685F] underline decoration-[#D6D2C5] underline-offset-4 hover:text-[#20251F]"
          >
            Skip
          </button>
        </div>
      </div>

      {/* Mini Scoreboard */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-2 text-xs tabular-nums">
        <span className="font-medium text-[#20251F]">{step.scoreboard.inningsLabel}</span>
        <div className="flex items-center gap-3 text-[#65685F]">
          <span>
            Score: <strong className="text-[#20251F]">{step.scoreboard.score}</strong>
          </span>
          <span>
            Over: <strong className="text-[#20251F]">{step.scoreboard.over}</strong>
          </span>
          {step.scoreboard.target && (
            <span className="font-medium text-[#185440]">{step.scoreboard.target}</span>
          )}
          <span>Def left: {step.scoreboard.defensiveLeft}</span>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-[#20251F]">{step.summary}</p>

      {/* Optional Strategy Picker */}
      {step.requiresStrategy && (
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
            Choose Batting Strategy
          </span>
          <div className="mt-1.5 inline-flex border border-[#D6D2C5] bg-[#F5F2E9]">
            {(["defensive", "balanced", "aggressive"] as PublicStrategy[]).map((s) => {
              const disabled = s === "defensive" && step.scoreboard.defensiveLeft === 0;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedStrategy(s)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-medium capitalize transition-colors",
                    selectedStrategy === s
                      ? "bg-[#185440] text-[#FCFAF4]"
                      : "text-[#20251F] hover:bg-[#FCFAF4]",
                    disabled && "opacity-40 cursor-not-allowed",
                  )}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Demo Question */}
      {step.question && (
        <div className="space-y-2 border-t border-[#D6D2C5] pt-3">
          <p className="text-sm font-medium text-[#20251F]">{step.question.prompt}</p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {step.question.options.map((opt) => {
              const isPicked = selectedAnswer === opt;
              const isRight = opt === step.question!.correctAnswer;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSelectedAnswer(opt)}
                  className={cn(
                    "border px-3 py-2 text-left text-xs font-medium transition-colors",
                    !questionAnswered &&
                      "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                    questionAnswered &&
                      isRight &&
                      "border-[#185440] bg-[#185440]/10 text-[#185440]",
                    questionAnswered &&
                      isPicked &&
                      !isRight &&
                      "border-[#AB422B] bg-[#AB422B]/10 text-[#AB422B]",
                    questionAnswered &&
                      !isPicked &&
                      !isRight &&
                      "border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]",
                  )}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {demoOutcome && (
            <div className="mt-2 border border-[#D6D2C5] bg-[#F5F2E9] px-3 py-2 text-xs">
              <span
                className={cn(
                  "font-semibold",
                  demoOutcome.isWicket ? "text-[#AB422B]" : "text-[#185440]",
                )}
              >
                Outcome: {demoOutcome.label}.
              </span>{" "}
              <span className="text-[#20251F]">{step.question.explanation}</span>
            </div>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between border-t border-[#D6D2C5] pt-3">
        <button
          type="button"
          onClick={handleBack}
          disabled={stepIndex === 0}
          className="border border-[#D6D2C5] bg-[#F5F2E9] px-3.5 py-1.5 text-xs font-medium text-[#20251F] disabled:opacity-40"
        >
          Back
        </button>

        <button
          type="button"
          onClick={() => void handleNext()}
          className="bg-[#185440] px-4 py-1.5 text-xs font-medium text-[#FCFAF4] hover:opacity-95"
        >
          {isLastStep ? "Finish Tutorial" : "Next"}
        </button>
      </div>
    </div>
  );
}
