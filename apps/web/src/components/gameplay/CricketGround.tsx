"use client";

import { useEffect, useRef, useState } from "react";
import { SpriteAnimation } from "@/components/gameplay/SpriteAnimation";
import {
  GAMEPLAY_ASSETS,
  preloadGameplayAssets,
  SPRITE_SPECS,
} from "@/features/gameplay/assets";

export type GroundAnimationPreset =
  | "idle"
  | "defensive"
  | "balanced"
  | "aggressive"
  | "bowling_delivery"
  | "dot"
  | "single"
  | "double"
  | "triple"
  | "four"
  | "six"
  | "wicket"
  | "toss";

export type PlaybackSpeed = 0.25 | 0.5 | 1;

interface CricketGroundProps {
  preset: GroundAnimationPreset;
  triggerKey: number;
  playbackSpeed?: PlaybackSpeed;
}

type BowlerAnimState = "idle" | "runup" | "delivery";
type BatterAnimState = "idle" | "defensive" | "balanced" | "aggressive";

interface TimelineRenderState {
  bowlerAnim: BowlerAnimState;
  bowlerFrame: number | undefined;
  bowlerX: number; // % from left
  batterAnim: BatterAnimState;
  batterFrame: number | undefined;
  ballVisible: boolean;
  ballX: number; // % from left
  ballY: number; // % from bottom (ground = 16%)
  ballScale: number;
  wicketsBroken: boolean;
  wicketsFrame: number;
  showEffect: "four" | "six" | null;
  isToss: boolean;
}

const INITIAL_RENDER_STATE: TimelineRenderState = {
  bowlerAnim: "idle",
  bowlerFrame: undefined,
  bowlerX: 6,
  batterAnim: "idle",
  batterFrame: undefined,
  ballVisible: false,
  ballX: 28,
  ballY: 46,
  ballScale: 1,
  wicketsBroken: false,
  wicketsFrame: 0,
  showEffect: null,
  isToss: false,
};

// Timeline milestones in milliseconds (at 1x speed)
const T_RUNUP_END = 540;
const T_DELIVERY_END = 1140; // 600ms across 6 frames (100ms/frame); release at frame 4 (t = 940ms)
const T_BALL_RELEASE = 940;
const T_BAT_CONTACT = 1520; // 580ms ball flight to batter
const T_BAT_SWING_START = 1240; // Swing reaches contact frame ~3 at T_BAT_CONTACT

export function CricketGround({
  preset,
  triggerKey,
  playbackSpeed = 1,
}: CricketGroundProps) {
  const [render, setRender] = useState<TimelineRenderState>(INITIAL_RENDER_STATE);
  const rafRef = useRef<number>(0);
  const speedRef = useRef<PlaybackSpeed>(playbackSpeed);
  speedRef.current = playbackSpeed;

  useEffect(() => {
    preloadGameplayAssets();
  }, []);

  useEffect(() => {
    cancelAnimationFrame(rafRef.current);

    if (preset === "idle") {
      setRender(INITIAL_RENDER_STATE);
      return;
    }

    if (preset === "toss") {
      setRender({ ...INITIAL_RENDER_STATE, isToss: true });
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setRender(INITIAL_RENDER_STATE);
      return;
    }

    const isSix = preset === "six" || preset === "aggressive";
    const isFour = preset === "four" || preset === "balanced";
    const isWicket = preset === "wicket";
    const isDot = preset === "dot" || preset === "defensive";
    const isRunPush =
      preset === "single" || preset === "double" || preset === "triple";

    const shotType: BatterAnimState =
      preset === "defensive" || isDot
        ? "defensive"
        : preset === "aggressive" || isSix
          ? "aggressive"
          : isWicket
            ? "aggressive"
            : "balanced";

    const shotFrameCount =
      shotType === "aggressive"
        ? SPRITE_SPECS.batterAggressive.frameCount
        : shotType === "defensive"
          ? SPRITE_SPECS.batterDefensive.frameCount
          : SPRITE_SPECS.batterBalanced.frameCount;

    const outboundDuration = isSix ? 760 : isFour ? 560 : isRunPush ? 460 : 300;
    const wicketImpactTime = T_BAT_CONTACT + 70;
    const totalDuration =
      (isWicket ? wicketImpactTime + 1100 : T_BAT_CONTACT + outboundDuration + 850);

    let virtualElapsedMs = 0;
    let lastTimestamp = performance.now();

    const step = (now: number) => {
      const dt = Math.min(50, now - lastTimestamp);
      lastTimestamp = now;
      virtualElapsedMs += dt * speedRef.current;

      const t = virtualElapsedMs;

      if (t >= totalDuration) {
        setRender(INITIAL_RENDER_STATE);
        return;
      }

      // 1. Bowler state (never jumps back to idle before follow-through completes)
      let bowlerAnim: BowlerAnimState = "idle";
      let bowlerFrame: number | undefined = undefined;
      let bowlerX = 6;

      if (t < T_RUNUP_END) {
        const u = t / T_RUNUP_END;
        bowlerAnim = "runup";
        bowlerFrame = Math.min(5, Math.floor(u * 6));
        bowlerX = 6 + u * 14; // 6% -> 20%
      } else if (t < T_DELIVERY_END) {
        const u = (t - T_RUNUP_END) / (T_DELIVERY_END - T_RUNUP_END);
        bowlerAnim = "delivery";
        bowlerFrame = Math.min(5, Math.floor(u * 6));
        bowlerX = 20; // stays planted at bowling crease
      } else if (t < T_DELIVERY_END + 180) {
        // Hold follow-through frame 5 briefly before returning to idle
        bowlerAnim = "delivery";
        bowlerFrame = 5;
        bowlerX = 20;
      } else {
        bowlerAnim = "idle";
        bowlerFrame = undefined;
        bowlerX = 20;
      }

      // 2. Batter state (synchronized so contact frame lands at T_BAT_CONTACT)
      let batterAnim: BatterAnimState = "idle";
      let batterFrame: number | undefined = undefined;
      const swingDuration = shotFrameCount * 88;
      if (t >= T_BAT_SWING_START && t < T_BAT_SWING_START + swingDuration) {
        const u = (t - T_BAT_SWING_START) / swingDuration;
        batterAnim = shotType;
        batterFrame = Math.min(shotFrameCount - 1, Math.floor(u * shotFrameCount));
      } else if (t >= T_BAT_SWING_START + swingDuration && t < T_BAT_CONTACT + 500) {
        batterAnim = shotType;
        batterFrame = shotFrameCount - 1;
      }

      // 3. Ball trajectory (starts at bowler's raised hand at T_BALL_RELEASE)
      let ballVisible = false;
      let ballX = 31;
      let ballY = 50;
      let ballScale = 1;
      let wicketsBroken = false;
      let wicketsFrame = 0;
      let showEffect: "four" | "six" | null = null;

      if (t >= T_BALL_RELEASE && t < T_BAT_CONTACT) {
        ballVisible = true;
        const u = (t - T_BALL_RELEASE) / (T_BAT_CONTACT - T_BALL_RELEASE);
        const targetX = isWicket ? 75 : 73;
        ballX = 31 + (targetX - 31) * u;

        // Bounce at u = 0.58 on pitch surface (y = 16%)
        if (u < 0.58) {
          const b = u / 0.58;
          ballY = 50 - 34 * (b * b);
        } else {
          const b = (u - 0.58) / 0.42;
          const endY = isWicket ? 26 : 34;
          ballY = 16 + (endY - 16) * Math.sin((b * Math.PI) / 2);
        }
        ballScale = 0.9 + 0.12 * u;
      } else if (t >= T_BAT_CONTACT) {
        if (isWicket) {
          if (t < wicketImpactTime) {
            ballVisible = true;
            const u = (t - T_BAT_CONTACT) / (wicketImpactTime - T_BAT_CONTACT);
            ballX = 75 + (84 - 75) * u;
            ballY = 26 - 2 * u;
          } else {
            wicketsBroken = true;
            const wU = Math.min(1, (t - wicketImpactTime) / 540);
            wicketsFrame = Math.min(5, Math.floor(wU * 6));
          }
        } else if (isDot) {
          if (t < T_BAT_CONTACT + 450) {
            ballVisible = true;
            const u = Math.min(1, (t - T_BAT_CONTACT) / 250);
            ballX = 73 - 6 * u;
            ballY = 34 - 18 * (u * u);
          }
        } else {
          // Outbound shot (Four, Six, Single, Double, Triple)
          if (isFour) showEffect = "four";
          if (isSix) showEffect = "six";

          const outEnd = T_BAT_CONTACT + outboundDuration;
          if (t < outEnd) {
            ballVisible = true;
            const u = (t - T_BAT_CONTACT) / outboundDuration;
            const endX = isSix ? 2 : isFour ? 3 : isRunPush ? 42 : 10;
            ballX = 73 - (73 - endX) * u;
            ballY = isSix
              ? 34 + 54 * Math.sin(u * Math.PI)
              : isFour
                ? 22 - 4 * u + 4 * Math.sin(u * Math.PI)
                : 28 + 12 * Math.sin(u * Math.PI);
            ballScale = isSix ? 1 + 0.25 * Math.sin(u * Math.PI) : 0.95;
          }
        }
      }

      setRender({
        bowlerAnim,
        bowlerFrame,
        bowlerX,
        batterAnim,
        batterFrame,
        ballVisible,
        ballX,
        ballY,
        ballScale,
        wicketsBroken,
        wicketsFrame,
        showEffect,
        isToss: false,
      });

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [preset, triggerKey]);

  const bowlerSpec =
    render.bowlerAnim === "runup"
      ? SPRITE_SPECS.bowlerRunup
      : render.bowlerAnim === "delivery"
        ? SPRITE_SPECS.bowlerDelivery
        : SPRITE_SPECS.bowlerIdle;

  const batterSpec =
    render.batterAnim === "defensive"
      ? SPRITE_SPECS.batterDefensive
      : render.batterAnim === "balanced"
        ? SPRITE_SPECS.batterBalanced
        : render.batterAnim === "aggressive"
          ? SPRITE_SPECS.batterAggressive
          : SPRITE_SPECS.batterIdle;

  const ballShadowOpacity = render.ballVisible
    ? Math.max(0.12, 0.42 - (render.ballY - 16) / 140)
    : 0;

  return (
    <section
      aria-label="Cricket Ground"
      className="relative h-[184px] w-full overflow-hidden border border-[#D6D2C5] bg-[#ECE7D8] sm:h-[236px]"
    >
      {/* Layer 1: Stadium / Ground Background */}
      <img
        src={GAMEPLAY_ASSETS.groundBg}
        alt="Cricket ground"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Layer 2: Extended Pitch Strip (compensates for transparent vertical padding in pitch.png) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[2%] h-[36%] overflow-hidden">
        <img
          src={GAMEPLAY_ASSETS.pitch}
          alt="Cricket pitch"
          className="h-full w-full scale-x-[1.12] scale-y-[2.2] object-contain object-center"
        />
      </div>

      {/* Layer 3: Bowler Ground Shadow & Sprite (left, facing right) */}
      <div
        className="pointer-events-none absolute bottom-[14%] h-[56%] aspect-square"
        style={{ left: `${render.bowlerX}%` }}
      >
        <div
          aria-hidden="true"
          className="absolute bottom-[1%] left-1/2 h-[7%] w-[46%] -translate-x-1/2 rounded-full bg-[#20251F]/25 blur-[1px]"
        />
        <SpriteAnimation
          src={bowlerSpec.src}
          frameCount={bowlerSpec.frameCount}
          frameDurationMs={bowlerSpec.durationMs}
          speedMultiplier={playbackSpeed}
          loop={render.bowlerAnim === "idle"}
          controlledFrame={render.bowlerFrame}
          ariaLabel="Bowler"
          className="relative h-full w-full"
        />
      </div>

      {/* Layer 4: Wickets (immediately behind batter on right) */}
      <div className="pointer-events-none absolute bottom-[13%] right-[9.5%] h-[35%] w-[7.5%]">
        {render.wicketsBroken ? (
          <SpriteAnimation
            src={SPRITE_SPECS.wicketsBreaking.src}
            frameCount={SPRITE_SPECS.wicketsBreaking.frameCount}
            frameDurationMs={SPRITE_SPECS.wicketsBreaking.durationMs}
            frameOffsets={SPRITE_SPECS.wicketsBreaking.frameOffsets}
            controlledFrame={render.wicketsFrame}
            ariaLabel="Wickets breaking"
            className="h-full w-full"
          />
        ) : (
          <img
            src={GAMEPLAY_ASSETS.wicketsStanding}
            alt="Standing wickets"
            className="h-full w-full translate-y-[8%] object-contain object-bottom"
          />
        )}
      </div>

      {/* Layer 5: Batter Ground Shadow & Sprite (right, facing left) */}
      <div className="pointer-events-none absolute bottom-[14%] right-[13%] h-[56%] aspect-square">
        <div
          aria-hidden="true"
          className="absolute bottom-[1%] left-1/2 h-[7%] w-[48%] -translate-x-1/2 rounded-full bg-[#20251F]/25 blur-[1px]"
        />
        <SpriteAnimation
          src={batterSpec.src}
          frameCount={batterSpec.frameCount}
          frameDurationMs={batterSpec.durationMs}
          speedMultiplier={playbackSpeed}
          loop={render.batterAnim === "idle"}
          controlledFrame={render.batterFrame}
          ariaLabel="Batter"
          className="relative h-full w-full"
        />
      </div>

      {/* Layer 6: Moving Ball Shadow & Animated Ball */}
      {render.ballVisible && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[14.5%] h-1.5 w-3.5 -translate-x-1/2 rounded-full bg-[#20251F] blur-[1px]"
            style={{
              left: `${render.ballX}%`,
              opacity: ballShadowOpacity,
            }}
          />
          <img
            src={GAMEPLAY_ASSETS.ball}
            alt="Cricket ball"
            className="pointer-events-none absolute h-3.5 w-3.5 object-contain sm:h-4 sm:w-4"
            style={{
              left: `${render.ballX}%`,
              bottom: `${render.ballY}%`,
              transform: `translate(-50%, 50%) scale(${render.ballScale})`,
            }}
          />
        </>
      )}

      {/* Layer 7: Boundary Effects (Four / Six) */}
      {render.showEffect && (
        <img
          src={
            render.showEffect === "six"
              ? GAMEPLAY_ASSETS.effectSix
              : GAMEPLAY_ASSETS.effectFour
          }
          alt={render.showEffect === "six" ? "Six runs" : "Four runs"}
          className="pointer-events-none absolute left-1/2 top-3 h-16 w-auto -translate-x-1/2 object-contain sm:h-20"
        />
      )}

      {/* Layer 8: Toss Coin */}
      {render.isToss && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#20251F]/25">
          <SpriteAnimation
            src={SPRITE_SPECS.tossCoin.src}
            frameCount={SPRITE_SPECS.tossCoin.frameCount}
            frameDurationMs={SPRITE_SPECS.tossCoin.durationMs}
            speedMultiplier={playbackSpeed}
            loop={true}
            resetKey={`toss-${triggerKey}`}
            ariaLabel="Toss coin spinning"
            className="h-20 w-20 sm:h-24 sm:w-24"
          />
        </div>
      )}
    </section>
  );
}
