"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { PracticeCategoryAvailability } from "@fanxi/shared";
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
  availability?: PracticeCategoryAvailability[];
  canPlay: boolean;
  onPlayStranger: () => void;
  onOpenFriendModal: () => void;
  onOpenPracticeSetup: () => void;
  onOpenModal: (topic: InfoModalTopic) => void;
  turnstileSlot?: React.ReactNode;
}

export function MatchControls({
  selectedCategory,
  onSelectCategory,
  selectedDifficulty,
  onSelectDifficulty,
  availability = [],
  canPlay,
  onPlayStranger,
  onOpenFriendModal,
  onOpenPracticeSetup,
  onOpenModal,
  turnstileSlot,
}: MatchControlsProps) {
  const [showMoreCategories, setShowMoreCategories] = useState(false);
  const [unavailableHint, setUnavailableHint] = useState<string | null>(null);

  const isCategoryReady = (category: string): boolean => {
    if (availability.length === 0) return true;
    const entry = availability.find((a) => a.category === category);
    if (!entry) return true;
    return selectedDifficulty === "Advanced"
      ? entry.advancedReady
      : entry.standardReady;
  };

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
            const ready = isCategoryReady(category);
            return (
              <button
                key={category}
                type="button"
                aria-disabled={!ready}
                title={
                  ready
                    ? category
                    : "More questions are being added to this category."
                }
                onClick={() => {
                  if (!ready) {
                    setUnavailableHint(
                      `${category}: More questions are being added to this category.`,
                    );
                    return;
                  }
                  setUnavailableHint(null);
                  onSelectCategory(category);
                  setShowMoreCategories(false);
                }}
                aria-pressed={isSelected}
                className={cn(
                  "px-2.5 py-1 text-xs transition-colors",
                  isSelected
                    ? "bg-[#185440] font-medium text-[#FCFAF4]"
                    : "bg-[#FCFAF4] text-[#20251F] hover:bg-[#FCFAF4]/80 border border-[#D6D2C5]/70",
                  !ready && "opacity-45 cursor-not-allowed",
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
              const ready = isCategoryReady(category);
              return (
                <button
                  key={category}
                  type="button"
                  aria-disabled={!ready}
                  title={
                    ready
                      ? category
                      : "More questions are being added to this category."
                  }
                  onClick={() => {
                    if (!ready) {
                      setUnavailableHint(
                        `${category}: More questions are being added to this category.`,
                      );
                      return;
                    }
                    setUnavailableHint(null);
                    onSelectCategory(category);
                    setShowMoreCategories(false);
                  }}
                  aria-pressed={isSelected}
                  className={cn(
                    "px-2.5 py-1 text-xs transition-colors",
                    isSelected
                      ? "bg-[#185440] font-medium text-[#FCFAF4]"
                      : "bg-[#FCFAF4] text-[#20251F] hover:text-[#185440]",
                    !ready && "opacity-45 cursor-not-allowed",
                  )}
                >
                  {category}
                </button>
              );
            })}
          </div>
        )}

        {unavailableHint && (
          <p className="mt-1.5 text-[11px] text-[#65685F]" role="status">
            {unavailableHint}
          </p>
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
            disabled={!isCategoryReady(selectedCategory)}
            onClick={onPlayStranger}
            title={
              !isCategoryReady(selectedCategory)
                ? `Insufficient approved ${selectedDifficulty} questions for ${selectedCategory}`
                : "Find a rival fan online"
            }
            className={cn(
              "min-h-[42px] px-4 py-2 text-center text-sm font-medium text-[#FCFAF4] transition-opacity",
              isCategoryReady(selectedCategory)
                ? "bg-[#185440] hover:opacity-95"
                : "bg-[#185440]/50 cursor-not-allowed",
            )}
          >
            Play a Stranger
          </button>

          <button
            type="button"
            onClick={onOpenFriendModal}
            className="min-h-[42px] border border-[#185440] bg-transparent px-4 py-2 text-center text-sm font-medium text-[#185440] transition-colors hover:bg-[#185440] hover:text-[#FCFAF4]"
          >
            Play a Friend
          </button>
        </div>

        {turnstileSlot}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={onOpenPracticeSetup}
              className={cn(
                "font-semibold underline decoration-[#185440] underline-offset-4",
                canPlay
                  ? "text-[#185440] hover:opacity-80"
                  : "text-[#65685F] hover:text-[#20251F]",
              )}
            >
              Practice (Unranked)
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
            Matchmaking &amp; Practice active. Friend rooms coming soon.
          </p>
        </div>
      </div>
    </section>
  );
}
