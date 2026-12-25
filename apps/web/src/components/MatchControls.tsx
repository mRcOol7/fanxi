"use client";

import {
  DIFFICULTY_LEVELS,
  QUIZ_CATEGORIES,
  type DifficultyLevel,
  type InfoModalTopic,
  type QuizCategory,
} from "@/config/game";
import { cn } from "@/utils/cn";

interface MatchControlsProps {
  selectedCategory: QuizCategory;
  onSelectCategory: (category: QuizCategory) => void;
  selectedDifficulty: DifficultyLevel;
  onSelectDifficulty: (difficulty: DifficultyLevel) => void;
  onOpenModal: (topic: InfoModalTopic) => void;
}

export function MatchControls({
  selectedCategory,
  onSelectCategory,
  selectedDifficulty,
  onSelectDifficulty,
  onOpenModal,
}: MatchControlsProps) {
  return (
    <section aria-label="Match Setup" className="border-b border-[#D6D2C5] py-5 space-y-5">
      {/* Category Selection */}
      <div>
        <div className="mb-2.5 flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#65685F]">
            2. Category
          </h2>
          <span className="text-xs font-medium text-[#20251F]">{selectedCategory}</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUIZ_CATEGORIES.map((category) => {
            const isSelected = category === selectedCategory;
            return (
              <button
                key={category}
                type="button"
                onClick={() => onSelectCategory(category)}
                aria-pressed={isSelected}
                className={cn(
                  "border px-2.5 py-1 text-xs transition-colors",
                  isSelected
                    ? "border-[#185440] bg-[#185440] font-medium text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#FCFAF4] text-[#20251F] hover:border-[#65685F]",
                )}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Difficulty Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#65685F]">
          3. Difficulty
        </h2>
        <div
          role="group"
          aria-label="Difficulty"
          className="inline-flex border border-[#D6D2C5] bg-[#FCFAF4]"
        >
          {DIFFICULTY_LEVELS.map((level) => {
            const isSelected = level === selectedDifficulty;
            return (
              <button
                key={level}
                type="button"
                onClick={() => onSelectDifficulty(level)}
                aria-pressed={isSelected}
                className={cn(
                  "px-3.5 py-1.5 text-xs font-medium transition-colors",
                  isSelected
                    ? "bg-[#20251F] text-[#FCFAF4]"
                    : "text-[#65685F] hover:text-[#20251F]",
                )}
              >
                {level}
              </button>
            );
          })}
        </div>
      </div>

      {/* Actions */}
      <div className="pt-1">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Matchmaking will be enabled in an upcoming phase"
            className="flex items-center justify-between border border-[#185440]/35 bg-[#185440]/10 px-4 py-2.5 text-left text-sm font-medium text-[#185440]/70 cursor-not-allowed"
          >
            <span>Play a Stranger</span>
            <span className="text-[11px] font-normal text-[#65685F]">Coming soon</span>
          </button>

          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Private friend rooms will be enabled in an upcoming phase"
            className="flex items-center justify-between border border-[#D6D2C5] bg-[#FCFAF4]/50 px-4 py-2.5 text-left text-sm font-medium text-[#65685F] cursor-not-allowed"
          >
            <span>Play a Friend</span>
            <span className="text-[11px] font-normal text-[#65685F]">Coming soon</span>
          </button>

          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Solo practice will be enabled in an upcoming phase"
            className="flex items-center justify-between border border-[#D6D2C5] bg-[#FCFAF4]/50 px-4 py-2.5 text-left text-sm font-medium text-[#65685F] cursor-not-allowed"
          >
            <span>Practice</span>
            <span className="text-[11px] font-normal text-[#65685F]">Coming soon</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal("how-to-play")}
            className="flex items-center justify-between border border-[#D6D2C5] bg-[#FCFAF4] px-4 py-2.5 text-left text-sm font-medium text-[#20251F] transition-colors hover:border-[#20251F]"
          >
            <span>How to Play</span>
            <span className="text-[11px] font-normal text-[#65685F]">Rules</span>
          </button>
        </div>
      </div>
    </section>
  );
}
