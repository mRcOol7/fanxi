"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  DIFFICULTY_LEVELS,
  MORE_CATEGORIES,
  PRIMARY_CATEGORIES,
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
  const [showMoreCategories, setShowMoreCategories] = useState(false);

  const isMoreCategorySelected = (MORE_CATEGORIES as readonly string[]).includes(
    selectedCategory,
  );

  return (
    <section aria-label="Match Setup" className="border-b border-[#D6D2C5] py-4 space-y-4">
      {/* Category Selection */}
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
            2. Category
          </h2>
          <span className="text-xs font-medium text-[#185440]">{selectedCategory}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRIMARY_CATEGORIES.map((category) => {
            const isSelected = category === selectedCategory;
            return (
              <button
                key={category}
                type="button"
                onClick={() => {
                  onSelectCategory(category);
                  setShowMoreCategories(false);
                }}
                aria-pressed={isSelected}
                className={cn(
                  "px-2.5 py-1 text-xs transition-colors",
                  isSelected
                    ? "bg-[#185440] font-medium text-[#FCFAF4]"
                    : "bg-[#FCFAF4] text-[#20251F] hover:bg-[#FCFAF4]/80 border border-[#D6D2C5]/70",
                )}
              >
                {category}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowMoreCategories((prev) => !prev)}
            aria-expanded={showMoreCategories}
            className={cn(
              "inline-flex items-center gap-1 px-2.5 py-1 text-xs transition-colors border",
              isMoreCategorySelected
                ? "border-[#185440] bg-[#185440] font-medium text-[#FCFAF4]"
                : "border-[#D6D2C5]/70 bg-[#FCFAF4] text-[#65685F] hover:text-[#20251F]",
            )}
          >
            <span>{isMoreCategorySelected ? `More: ${selectedCategory}` : "More"}</span>
            {showMoreCategories ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>

        {showMoreCategories && (
          <div
            role="group"
            aria-label="More categories"
            className="mt-2 flex flex-wrap gap-1.5 border-t border-[#D6D2C5]/70 pt-2"
          >
            {MORE_CATEGORIES.map((category) => {
              const isSelected = category === selectedCategory;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => {
                    onSelectCategory(category);
                    setShowMoreCategories(false);
                  }}
                  aria-pressed={isSelected}
                  className={cn(
                    "px-2.5 py-1 text-xs transition-colors",
                    isSelected
                      ? "bg-[#185440] font-medium text-[#FCFAF4]"
                      : "bg-[#FCFAF4] text-[#20251F] hover:text-[#185440]",
                  )}
                >
                  {category}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Difficulty Selector */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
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
                  "px-3 py-1 text-xs font-medium transition-colors",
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
      <div className="pt-1 space-y-2">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="min-h-[42px] bg-[#185440]/60 px-4 py-2 text-center text-sm font-medium text-[#FCFAF4] cursor-not-allowed"
          >
            Play a Stranger
          </button>

          <button
            type="button"
            disabled
            aria-disabled="true"
            className="min-h-[42px] border border-[#185440]/45 bg-transparent px-4 py-2 text-center text-sm font-medium text-[#185440]/65 cursor-not-allowed"
          >
            Play a Friend
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="font-medium text-[#65685F]/70 cursor-not-allowed"
            >
              Practice
            </button>
            <button
              type="button"
              onClick={() => onOpenModal("how-to-play")}
              className="font-medium text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4 hover:text-[#185440] hover:decoration-[#185440]"
            >
              How to Play
            </button>
          </div>

          <p className="text-[11px] text-[#65685F]">
            Matchmaking and practice modes open in Phase 2.
          </p>
        </div>
      </div>
    </section>
  );
}
