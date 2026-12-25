"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";

export interface SpriteAnimationProps {
  src: string;
  frameCount: number;
  frameDurationMs: number;
  loop?: boolean;
  paused?: boolean;
  resetKey?: string | number;
  frameOffsets?: readonly [number, number][];
  onFrameChange?: (frameIndex: number) => void;
  onComplete?: () => void;
  ariaLabel: string;
  className?: string;
}

export function SpriteAnimation({
  src,
  frameCount,
  frameDurationMs,
  loop = false,
  paused = false,
  resetKey = 0,
  frameOffsets,
  onFrameChange,
  onComplete,
  ariaLabel,
  className,
}: SpriteAnimationProps) {
  const [frameIndex, setFrameIndex] = useState(0);
  const completedRef = useRef(false);
  const onFrameRef = useRef(onFrameChange);
  const onCompleteRef = useRef(onComplete);

  onFrameRef.current = onFrameChange;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    setFrameIndex(0);
    completedRef.current = false;
    onFrameRef.current?.(0);
  }, [src, resetKey]);

  useEffect(() => {
    if (paused || frameCount <= 1) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      if (!loop && !completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current?.();
      }
      return;
    }

    let rafId = 0;
    let lastTick = performance.now();
    let currentFrame = 0;

    const tick = (now: number) => {
      if (now - lastTick >= frameDurationMs) {
        const steps = Math.floor((now - lastTick) / frameDurationMs);
        lastTick += steps * frameDurationMs;

        if (loop) {
          currentFrame = (currentFrame + steps) % frameCount;
          setFrameIndex(currentFrame);
          onFrameRef.current?.(currentFrame);
        } else {
          const next = currentFrame + steps;
          if (next >= frameCount - 1) {
            currentFrame = frameCount - 1;
            setFrameIndex(currentFrame);
            onFrameRef.current?.(currentFrame);
            if (!completedRef.current) {
              completedRef.current = true;
              onCompleteRef.current?.();
            }
            return;
          }
          currentFrame = next;
          setFrameIndex(currentFrame);
          onFrameRef.current?.(currentFrame);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [src, frameCount, frameDurationMs, loop, paused, resetKey]);

  const posX = frameCount > 1 ? (frameIndex / (frameCount - 1)) * 100 : 0;
  const offset = frameOffsets?.[frameIndex];
  const transform =
    offset && (offset[0] !== 0 || offset[1] !== 0)
      ? `translate(${offset[0]}px, ${offset[1]}px)`
      : undefined;

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={cn("bg-no-repeat select-none", className)}
      style={{
        backgroundImage: `url(${src})`,
        backgroundSize: `${frameCount * 100}% 100%`,
        backgroundPosition: `${posX}% 0%`,
        transform,
      }}
    />
  );
}
