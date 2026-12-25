"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";

export interface SpriteAnimationProps {
  src: string;
  frameCount: number;
  frameDurationMs: number;
  loop?: boolean;
  paused?: boolean;
  speedMultiplier?: number;
  controlledFrame?: number;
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
  speedMultiplier = 1,
  controlledFrame,
  resetKey = 0,
  frameOffsets,
  onFrameChange,
  onComplete,
  ariaLabel,
  className,
}: SpriteAnimationProps) {
  const [internalFrame, setInternalFrame] = useState(0);
  const completedRef = useRef(false);
  const onFrameRef = useRef(onFrameChange);
  const onCompleteRef = useRef(onComplete);

  onFrameRef.current = onFrameChange;
  onCompleteRef.current = onComplete;

  const isControlled = controlledFrame !== undefined;

  useEffect(() => {
    if (isControlled) return;
    setInternalFrame(0);
    completedRef.current = false;
    onFrameRef.current?.(0);
  }, [src, resetKey, isControlled]);

  useEffect(() => {
    if (isControlled || paused || frameCount <= 1) return;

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

    const effectiveDuration = Math.max(16, frameDurationMs / Math.max(0.1, speedMultiplier));
    let rafId = 0;
    let lastTick = performance.now();
    let currentFrame = 0;

    const tick = (now: number) => {
      if (now - lastTick >= effectiveDuration) {
        const steps = Math.floor((now - lastTick) / effectiveDuration);
        lastTick += steps * effectiveDuration;

        if (loop) {
          currentFrame = (currentFrame + steps) % frameCount;
          setInternalFrame(currentFrame);
          onFrameRef.current?.(currentFrame);
        } else {
          const next = currentFrame + steps;
          if (next >= frameCount - 1) {
            currentFrame = frameCount - 1;
            setInternalFrame(currentFrame);
            onFrameRef.current?.(currentFrame);
            if (!completedRef.current) {
              completedRef.current = true;
              onCompleteRef.current?.();
            }
            return;
          }
          currentFrame = next;
          setInternalFrame(currentFrame);
          onFrameRef.current?.(currentFrame);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isControlled, src, frameCount, frameDurationMs, loop, paused, speedMultiplier, resetKey]);

  const activeFrame = isControlled
    ? Math.max(0, Math.min(frameCount - 1, controlledFrame))
    : internalFrame;

  const posX = frameCount > 1 ? (activeFrame / (frameCount - 1)) * 100 : 0;
  const offset = frameOffsets?.[activeFrame];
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
