"use client";

import { useEffect, useRef, useState } from "react";
import { SpriteAnimation } from "@/components/gameplay/SpriteAnimation";
import {
  GAMEPLAY_ASSETS,
  preloadGameplayAssets,
  SPRITE_SPECS,
} from "@/features/gameplay/assets";
import { triggerHaptic } from "@/services/haptics.service";
import { soundManager } from "@/services/sound.service";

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
  debugAnchors?: boolean;
  vibrationEnabled?: boolean;
  onContactOrImpact?: () => void;
}

type BowlerAnimState = "idle" | "runup" | "delivery";
type BatterAnimState = "idle" | "defensive" | "balanced" | "aggressive";

interface TimelineRenderState {
  bowlerAnim: BowlerAnimState;
  bowlerFrame: number | undefined;
  bowlerX: number;
  batterAnim: BatterAnimState;
  batterFrame: number | undefined;
  ballVisible: boolean;
  ballX: number;
  ballY: number;
  ballScale: number;
  wicketsBroken: boolean;
  wicketsFrame: number;
  showEffect: "four" | "six" | null;
  isToss: boolean;
}

// Measured sprite anchor coordinates in ground percentage units
const ANCHORS = {
  groundBaselineY: 13,
  release: { x: 13.6, y: 66.8 }, // bowler-delivery frame 4 raised fingertips behind popping crease (left=2.5%)
  wicketImpact: { x: 86.5, y: 25 },
  batContact: {
    defensive: { x: 72.1, y: 22.0 }, // batter-defensive frame 3 blade midpoint
    balanced: { x: 70.7, y: 28.5 }, // batter-balanced frame 4 blade midpoint
    aggressive: { x: 71.3, y: 36.6 }, // batter-aggressive frame 5 blade midpoint
  },
} as const;

const INITIAL_RENDER_STATE: TimelineRenderState = {
  bowlerAnim: "idle",
  bowlerFrame: undefined,
  bowlerX: -5,
  batterAnim: "idle",
  batterFrame: undefined,
  ballVisible: false,
  ballX: ANCHORS.release.x,
  ballY: ANCHORS.release.y,
  ballScale: 1,
  wicketsBroken: false,
  wicketsFrame: 0,
  showEffect: null,
  isToss: false,
};

// Timeline milestones in ms (1x)
const T_RUNUP_END = 540;
const T_BALL_RELEASE = 940; // bowler-delivery frame 4
const T_DELIVERY_END = 1140; // bowler-delivery frame 5 complete
const T_BAT_CONTACT = 1520;
const T_BAT_SWING_START = 1200;

export function CricketGround({
  preset,
  triggerKey,
  playbackSpeed = 1,
  debugAnchors = false,
  vibrationEnabled = true,
  onContactOrImpact,
}: CricketGroundProps) {
  const [render, setRender] = useState<TimelineRenderState>(INITIAL_RENDER_STATE);
  const rafRef = useRef<number>(0);
  const speedRef = useRef<PlaybackSpeed>(playbackSpeed);
  speedRef.current = playbackSpeed;
  const vibrationRef = useRef(vibrationEnabled);
  vibrationRef.current = vibrationEnabled;
  const contactFiredRef = useRef(false);
  const onContactRef = useRef(onContactOrImpact);
  onContactRef.current = onContactOrImpact;

  useEffect(() => {
    preloadGameplayAssets();
  }, []);

  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    contactFiredRef.current = false;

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

    const shotType: Exclude<BatterAnimState, "idle"> =
      preset === "defensive" || isDot
        ? "defensive"
        : preset === "aggressive" || isSix
          ? "aggressive"
          : isWicket
            ? "aggressive"
            : "balanced";

    const contactPoint = ANCHORS.batContact[shotType];
    const shotFrameCount =
      shotType === "aggressive"
        ? SPRITE_SPECS.batterAggressive.frameCount
        : shotType === "defensive"
          ? SPRITE_SPECS.batterDefensive.frameCount
          : SPRITE_SPECS.batterBalanced.frameCount;

    const outboundDuration = isSix ? 760 : isFour ? 560 : isRunPush ? 460 : 300;
    const wicketImpactTime = T_BAT_CONTACT + 80;
    const totalDuration = isWicket
      ? wicketImpactTime + 1100
      : T_BAT_CONTACT + outboundDuration + 850;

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

      // 1. Bowler runs from -5% up to 2.5% (delivery stride front foot stays behind white popping crease)
      let bowlerAnim: BowlerAnimState = "idle";
      let bowlerFrame: number | undefined = undefined;
      let bowlerX = -5;

      if (t < T_RUNUP_END) {
        const u = t / T_RUNUP_END;
        bowlerAnim = "runup";
        bowlerFrame = Math.min(5, Math.floor(u * 6));
        bowlerX = -5 + u * 7.5; // -5% -> 2.5%
      } else if (t < T_DELIVERY_END) {
        const u = (t - T_RUNUP_END) / (T_DELIVERY_END - T_RUNUP_END);
        bowlerAnim = "delivery";
        bowlerFrame = Math.min(5, Math.floor(u * 6));
        bowlerX = 2.5;
      } else if (t < T_DELIVERY_END + 220) {
        bowlerAnim = "delivery";
        bowlerFrame = 5;
        bowlerX = 2.5;
      } else {
        bowlerAnim = "idle";
        bowlerFrame = undefined;
        bowlerX = 2.5;
      }

      // 2. Batter swing aligned so blade contact frame lands at T_BAT_CONTACT
      let batterAnim: BatterAnimState = "idle";
      let batterFrame: number | undefined = undefined;
      const swingDuration = shotFrameCount * 82;
      if (t >= T_BAT_SWING_START && t < T_BAT_SWING_START + swingDuration) {
        const u = (t - T_BAT_SWING_START) / swingDuration;
        batterAnim = shotType;
        batterFrame = Math.min(shotFrameCount - 1, Math.floor(u * shotFrameCount));
      } else if (t >= T_BAT_SWING_START + swingDuration && t < T_BAT_CONTACT + 520) {
        batterAnim = shotType;
        batterFrame = shotFrameCount - 1;
      }

      // 3. Ball trajectory from bowler's raised fingertips -> pitch bounce -> exact bat blade / wickets
      let ballVisible = false;
      let ballX: number = ANCHORS.release.x;
      let ballY: number = ANCHORS.release.y;
      let ballScale = 1;
      let wicketsBroken = false;
      let wicketsFrame = 0;
      let showEffect: "four" | "six" | null = null;

      if (t >= T_BALL_RELEASE && t < T_BAT_CONTACT) {
        ballVisible = true;
        const u = (t - T_BALL_RELEASE) / (T_BAT_CONTACT - T_BALL_RELEASE);
        const destX = isWicket ? 76 : contactPoint.x;
        const destY = isWicket ? 28 : contactPoint.y;

        ballX = ANCHORS.release.x + (destX - ANCHORS.release.x) * u;

        if (u < 0.58) {
          const b = u / 0.58;
          ballY = ANCHORS.release.y - (ANCHORS.release.y - 16) * (b * b);
        } else {
          const b = (u - 0.58) / 0.42;
          ballY = 16 + (destY - 16) * Math.sin((b * Math.PI) / 2);
        }
        ballScale = 0.9 + 0.1 * u;
      } else if (t >= T_BAT_CONTACT) {
        if (!contactFiredRef.current && (isWicket ? t >= wicketImpactTime : true)) {
          contactFiredRef.current = true;
          const dedupeBase = `${preset}-${triggerKey}`;
          if (isWicket) {
            soundManager.play("wicket", `wicket:${dedupeBase}`);
            triggerHaptic("wicket", vibrationRef.current);
          } else {
            soundManager.play("batHit", `bat:${dedupeBase}`);
            triggerHaptic("bat_contact", vibrationRef.current);
            if (isFour) {
              soundManager.play("crowdFour", `crowd4:${dedupeBase}`);
              triggerHaptic("four", vibrationRef.current);
            } else if (isSix) {
              soundManager.play("crowdSix", `crowd6:${dedupeBase}`);
              triggerHaptic("six", vibrationRef.current);
            }
          }
          onContactRef.current?.();
        }
        if (isWicket) {
          if (t < wicketImpactTime) {
            ballVisible = true;
            const u = (t - T_BAT_CONTACT) / (wicketImpactTime - T_BAT_CONTACT);
            ballX = 76 + (ANCHORS.wicketImpact.x - 76) * u;
            ballY = 28 + (ANCHORS.wicketImpact.y - 28) * u;
          } else {
            wicketsBroken = true;
            const wU = Math.min(1, (t - wicketImpactTime) / 540);
            wicketsFrame = Math.min(5, Math.floor(wU * 6));
          }
        } else if (isDot) {
          if (t < T_BAT_CONTACT + 450) {
            ballVisible = true;
            const u = Math.min(1, (t - T_BAT_CONTACT) / 250);
            ballX = contactPoint.x - 6 * u;
            ballY = contactPoint.y - (contactPoint.y - 16) * (u * u);
          }
        } else {
          if (isFour) showEffect = "four";
          if (isSix) showEffect = "six";

          const outEnd = T_BAT_CONTACT + outboundDuration;
          if (t < outEnd) {
            ballVisible = true;
            const u = (t - T_BAT_CONTACT) / outboundDuration;
            const endX = isSix ? 2 : isFour ? 3 : isRunPush ? 42 : 10;
            ballX = contactPoint.x - (contactPoint.x - endX) * u;
            ballY = isSix
              ? contactPoint.y + 52 * Math.sin(u * Math.PI)
              : isFour
                ? contactPoint.y - (contactPoint.y - 16) * u
                : contactPoint.y + 10 * Math.sin(u * Math.PI);
            ballScale = isSix ? 1 + 0.22 * Math.sin(u * Math.PI) : 0.95;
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

  const activeContact =
    render.batterAnim === "defensive"
      ? ANCHORS.batContact.defensive
      : render.batterAnim === "aggressive"
        ? ANCHORS.batContact.aggressive
        : ANCHORS.batContact.balanced;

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

      {/* Layer 2: Pitch visible artwork (y:104..183 = 28.6% of height) mapped cleanly to bottom 8%..30% */}
      <div className="pointer-events-none absolute inset-x-[2%] bottom-[8%] h-[22%] overflow-hidden">
        <img
          src={GAMEPLAY_ASSETS.pitch}
          alt="Cricket pitch"
          className="w-full h-[350%] max-w-none -translate-y-[37.1%]"
        />
      </div>

      {/* Layer 3: Bowler Ground Shadow & Sprite (left, feet on pitch at bottom 13%) */}
      <div
        className="pointer-events-none absolute bottom-[13%] h-[56%] aspect-square"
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

      {/* Layer 4: Wickets (immediately behind batter on right, aligned on pitch) */}
      <div className="pointer-events-none absolute bottom-[13%] right-[10%] h-[34%] w-[7%]">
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
            className="h-full w-full translate-y-[6%] object-contain object-bottom"
          />
        )}
      </div>

      {/* Layer 5: Batter Ground Shadow & Sprite (right, feet on pitch at bottom 13%) */}
      <div className="pointer-events-none absolute bottom-[13%] right-[13.5%] h-[56%] aspect-square">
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

      {/* Layer 6: Moving Ball Shadow & Animated Ball (~25% smaller) */}
      {render.ballVisible && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[14.5%] h-1 w-2.5 -translate-x-1/2 rounded-full bg-[#20251F] blur-[1px]"
            style={{
              left: `${render.ballX}%`,
              opacity: ballShadowOpacity,
            }}
          />
          <img
            src={GAMEPLAY_ASSETS.ball}
            alt="Cricket ball"
            className="pointer-events-none absolute h-2.5 w-2.5 object-contain sm:h-3 sm:w-3"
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

      {/* Dev-Only Debug Anchors Overlay (Disabled by default) */}
      {debugAnchors && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 text-[9px]">
          {/* Ground baseline */}
          <div
            className="absolute inset-x-0 border-t border-dashed border-blue-600/80"
            style={{ bottom: `${ANCHORS.groundBaselineY}%` }}
          />
          {/* Pitch visible bounds */}
          <div
            className="absolute border border-dashed border-amber-600/80"
            style={{ left: "8%", right: "8%", bottom: "8%", top: "70%" }}
          />
          {/* Release point */}
          <DebugDot x={ANCHORS.release.x} y={ANCHORS.release.y} label="Rel" color="bg-emerald-600" />
          {/* Bat contact point */}
          <DebugDot x={activeContact.x} y={activeContact.y} label="Bat" color="bg-orange-600" />
          {/* Wicket impact point */}
          <DebugDot x={ANCHORS.wicketImpact.x} y={ANCHORS.wicketImpact.y} label="Wkt" color="bg-red-600" />
          {/* Ball centre */}
          {render.ballVisible && (
            <DebugDot x={render.ballX} y={render.ballY} label="Ball" color="bg-purple-700" />
          )}
        </div>
      )}
    </section>
  );
}

function DebugDot({
  x,
  y,
  label,
  color,
}: {
  x: number;
  y: number;
  label: string;
  color: string;
}) {
  return (
    <div
      className="absolute flex items-center gap-0.5 -translate-x-1/2 translate-y-1/2"
      style={{ left: `${x}%`, bottom: `${y}%` }}
    >
      <span className={`h-2 w-2 rounded-full ${color} ring-1 ring-white`} />
      <span className="bg-white/85 px-0.5 font-mono text-[8px] text-black">{label}</span>
    </div>
  );
}
