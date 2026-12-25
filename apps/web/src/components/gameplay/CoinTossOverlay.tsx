"use client";

import { useEffect, useRef, useState } from "react";
import { SpriteAnimation } from "@/components/gameplay/SpriteAnimation";
import { SPRITE_SPECS } from "@/features/gameplay/assets";
import { soundManager } from "@/services/sound.service";
import { cn } from "@/utils/cn";

export type CoinTossPhase =
  | "toss_selection"
  | "coin_spin"
  | "toss_won"
  | "toss_lost"
  | "bat_bowl_selection";

export type CoinSide = "heads" | "tails";
export type BatBowlChoice = "bat" | "bowl";

interface CoinTossOverlayProps {
  phase: CoinTossPhase;
  selectedSide: CoinSide;
  revealedSide: CoinSide;
  selectionTimerSeconds: number;
  decisionTimerSeconds: number;
  selectedBatBowl: BatBowlChoice;
  triggerKey: number;
  onSelectSide: (side: CoinSide) => void;
  onSelectBatBowl: (choice: BatBowlChoice) => void;
}

export function CoinTossOverlay({
  phase,
  selectedSide,
  revealedSide,
  selectionTimerSeconds,
  decisionTimerSeconds,
  selectedBatBowl,
  triggerKey,
  onSelectSide,
  onSelectBatBowl,
}: CoinTossOverlayProps) {
  const [coinOffsetY, setCoinOffsetY] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    if (phase !== "coin_spin") {
      setCoinOffsetY(0);
      return;
    }

    soundManager.play("toss", `toss:${triggerKey}`);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setCoinOffsetY(0);
      return;
    }

    const duration = 1200;
    const start = performance.now();

    const animate = (now: number) => {
      const u = Math.min(1, (now - start) / duration);
      // Natural upward toss and downward fall (-42px peak)
      setCoinOffsetY(-42 * Math.sin(u * Math.PI));
      if (u < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        setCoinOffsetY(0);
      }
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase, triggerKey]);

  const revealedFrame = revealedSide === "heads" ? 0 : 3;

  return (
    <section
      aria-label="Coin Toss"
      className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 space-y-4 text-center"
    >
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
        <span>Coin Toss</span>
        {phase === "toss_selection" && (
          <span className="text-[#185440] tabular-nums">
            Call in {selectionTimerSeconds}s
          </span>
        )}
        {phase === "bat_bowl_selection" && (
          <span className="text-[#185440] tabular-nums">
            Decide in {decisionTimerSeconds}s (Default: Bat First)
          </span>
        )}
      </div>

      {/* Coin Visual */}
      <div className="flex justify-center py-2">
        <div style={{ transform: `translateY(${coinOffsetY}px)` }}>
          <SpriteAnimation
            src={SPRITE_SPECS.tossCoin.src}
            frameCount={SPRITE_SPECS.tossCoin.frameCount}
            frameDurationMs={SPRITE_SPECS.tossCoin.durationMs}
            loop={phase === "coin_spin"}
            controlledFrame={phase === "coin_spin" ? undefined : revealedFrame}
            resetKey={`toss-${phase}-${triggerKey}`}
            ariaLabel={`Coin toss (${revealedSide})`}
            className="h-20 w-20 sm:h-24 sm:w-24"
          />
        </div>
      </div>

      {/* Phase-Specific Controls & Status */}
      {phase === "toss_selection" && (
        <div className="space-y-2">
          <p className="text-xs text-[#65685F]">Choose Heads or Tails (5s)</p>
          <div className="mx-auto grid max-w-xs grid-cols-2 gap-2">
            {(["heads", "tails"] as CoinSide[]).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => onSelectSide(side)}
                className={cn(
                  "min-h-[40px] border px-3 py-2 text-xs font-semibold capitalize transition-colors",
                  selectedSide === side
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                )}
              >
                {side}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === "coin_spin" && (
        <p className="text-sm font-medium text-[#20251F]">
          Coin in the air... You called <strong className="capitalize">{selectedSide}</strong>.
        </p>
      )}

      {phase === "toss_won" && (
        <div className="space-y-1">
          <p className="font-editorial text-lg font-semibold text-[#185440]">
            You won the toss!
          </p>
          <p className="text-xs text-[#65685F] capitalize">
            Coin landed on {revealedSide}. Choose Batting or Bowling next.
          </p>
        </div>
      )}

      {phase === "toss_lost" && (
        <div className="space-y-1">
          <p className="font-editorial text-lg font-semibold text-[#AB422B]">
            Opponent won the toss
          </p>
          <p className="text-xs text-[#65685F] capitalize">
            Coin landed on {revealedSide}. Waiting for opponent&apos;s choice (10s).
          </p>
        </div>
      )}

      {phase === "bat_bowl_selection" && (
        <div className="space-y-2.5">
          <p className="text-sm font-medium text-[#20251F]">
            Choose your role for the first innings:
          </p>
          <div className="mx-auto grid max-w-xs grid-cols-2 gap-2">
            {(
              [
                { id: "bat", label: "Bat First" },
                { id: "bowl", label: "Bowl First" },
              ] as Array<{ id: BatBowlChoice; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectBatBowl(opt.id)}
                className={cn(
                  "min-h-[40px] border px-3 py-2 text-xs font-semibold transition-colors",
                  selectedBatBowl === opt.id
                    ? "border-[#185440] bg-[#185440] text-[#FCFAF4]"
                    : "border-[#D6D2C5] bg-[#F5F2E9] text-[#20251F] hover:border-[#185440]",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
