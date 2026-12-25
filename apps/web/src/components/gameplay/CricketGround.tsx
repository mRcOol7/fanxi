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

interface CricketGroundProps {
  preset: GroundAnimationPreset;
  triggerKey: number;
}

type SequenceStage =
  | "idle"
  | "runup"
  | "delivery"
  | "ball_flight"
  | "outcome"
  | "toss";

interface BallPosition {
  visible: boolean;
  xPct: number;
  yPct: number;
  scale: number;
}

export function CricketGround({ preset, triggerKey }: CricketGroundProps) {
  const [stage, setStage] = useState<SequenceStage>("idle");
  const [bowlerX, setBowlerX] = useState(8); // % from left
  const [ball, setBall] = useState<BallPosition>({
    visible: false,
    xPct: 26,
    yPct: 48,
    scale: 1,
  });
  const [batterAction, setBatterAction] = useState<
    "idle" | "defensive" | "balanced" | "aggressive"
  >("idle");
  const [wicketsBroken, setWicketsBroken] = useState(false);
  const [showEffect, setShowEffect] = useState<"four" | "six" | null>(null);

  const rafRef = useRef<number>(0);
  const timeoutRef = useRef<number>(0);

  useEffect(() => {
    preloadGameplayAssets();
  }, []);

  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    window.clearTimeout(timeoutRef.current);

    setWicketsBroken(false);
    setShowEffect(null);
    setBall({ visible: false, xPct: 26, yPct: 48, scale: 1 });
    setBowlerX(8);
    setBatterAction("idle");

    if (preset === "idle") {
      setStage("idle");
      return;
    }

    if (preset === "toss") {
      setStage("toss");
      return;
    }

    // Direct batter-only shot previews still play smoothly from run-up -> delivery -> outcome
    setStage("runup");

    const runupDuration = 540;
    const startTime = performance.now();

    const animateRunup = (now: number) => {
      const t = Math.min(1, (now - startTime) / runupDuration);
      setBowlerX(8 + t * 14); // 8% -> 22%
      if (t < 1) {
        rafRef.current = requestAnimationFrame(animateRunup);
      } else {
        setStage("delivery");
      }
    };

    rafRef.current = requestAnimationFrame(animateRunup);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.clearTimeout(timeoutRef.current);
    };
  }, [preset, triggerKey]);

  const launchBallFlight = () => {
    setStage("ball_flight");

    const isSix = preset === "six" || preset === "aggressive";
    const isFour = preset === "four" || preset === "balanced";
    const isWicket = preset === "wicket";
    const isDot = preset === "dot" || preset === "defensive";
    const isRunPush =
      preset === "single" || preset === "double" || preset === "triple";

    // Trigger batter shot right before ball reaches batter
    const shotKind =
      preset === "defensive" || isDot
        ? "defensive"
        : preset === "aggressive" || isSix
          ? "aggressive"
          : preset === "wicket"
            ? "aggressive"
            : "balanced";

    const flightDuration = 520; // bowler (27%) -> pitch bounce (52%) -> batter/stumps (74%/84%)
    const start = performance.now();

    const animateInbound = (now: number) => {
      const t = Math.min(1, (now - start) / flightDuration);
      const targetX = isWicket ? 83 : 73;
      const xPct = 27 + (targetX - 27) * t;

      // Two-segment bounce: release (y=46) -> pitch bounce at t=0.58 (y=22) -> batter height (y=36) or stumps (y=28)
      let yPct: number;
      if (t < 0.58) {
        const u = t / 0.58;
        yPct = 46 - 24 * (u * u);
      } else {
        const u = (t - 0.58) / 0.42;
        const endY = isWicket ? 26 : 36;
        yPct = 22 + (endY - 22) * Math.sin((u * Math.PI) / 2);
      }

      if (t >= 0.72) {
        setBatterAction(shotKind);
      }

      setBall({ visible: true, xPct, yPct, scale: 0.9 + 0.15 * t });

      if (t < 1) {
        rafRef.current = requestAnimationFrame(animateInbound);
        return;
      }

      // Bat contact / Stump impact
      if (isWicket) {
        setWicketsBroken(true);
        setBall((b) => ({ ...b, visible: false }));
        setStage("outcome");
        timeoutRef.current = window.setTimeout(() => {
          setStage("idle");
          setBatterAction("idle");
          setBowlerX(8);
        }, 1200);
        return;
      }

      if (isDot) {
        setBall({ visible: true, xPct: 68, yPct: 21, scale: 0.9 });
        setStage("outcome");
        timeoutRef.current = window.setTimeout(() => {
          setStage("idle");
          setBatterAction("idle");
          setBall((b) => ({ ...b, visible: false }));
          setBowlerX(8);
        }, 1000);
        return;
      }

      // Outbound trajectory (Single/Double/Triple/Four/Six)
      const outDuration = isSix ? 750 : isFour ? 560 : 480;
      const outStart = performance.now();
      if (isFour) setShowEffect("four");
      if (isSix) setShowEffect("six");

      const animateOutbound = (outNow: number) => {
        const u = Math.min(1, (outNow - outStart) / outDuration);
        const endX = isSix ? 2 : isFour ? 4 : isRunPush ? 42 : 12;
        const outX = 73 - (73 - endX) * u;
        const outY = isSix
          ? 36 + 52 * Math.sin(u * Math.PI) // high aerial arc
          : isFour
            ? 24 + 4 * Math.sin(u * Math.PI) // ground-level boundary drive
            : 30 + 12 * Math.sin(u * Math.PI); // infield push

        setBall({
          visible: u < 0.98,
          xPct: outX,
          yPct: outY,
          scale: isSix ? 1 + 0.25 * Math.sin(u * Math.PI) : 0.95,
        });

        if (u < 1) {
          rafRef.current = requestAnimationFrame(animateOutbound);
        } else {
          setStage("outcome");
          timeoutRef.current = window.setTimeout(() => {
            setStage("idle");
            setBatterAction("idle");
            setShowEffect(null);
            setBowlerX(8);
          }, 950);
        }
      };

      rafRef.current = requestAnimationFrame(animateOutbound);
    };

    rafRef.current = requestAnimationFrame(animateInbound);
  };

  const bowlerSpec =
    stage === "runup"
      ? SPRITE_SPECS.bowlerRunup
      : stage === "delivery"
        ? SPRITE_SPECS.bowlerDelivery
        : SPRITE_SPECS.bowlerIdle;

  const batterSpec =
    batterAction === "defensive"
      ? SPRITE_SPECS.batterDefensive
      : batterAction === "balanced"
        ? SPRITE_SPECS.batterBalanced
        : batterAction === "aggressive"
          ? SPRITE_SPECS.batterAggressive
          : SPRITE_SPECS.batterIdle;

  return (
    <section
      aria-label="Cricket Ground"
      className="relative h-[176px] w-full overflow-hidden border border-[#D6D2C5] bg-[#ECE7D8] sm:h-[224px]"
    >
      {/* Layer 1: Stadium / Ground Background */}
      <img
        src={GAMEPLAY_ASSETS.groundBg}
        alt="Cricket ground"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Layer 2: Pitch aligned beneath both characters */}
      <img
        src={GAMEPLAY_ASSETS.pitch}
        alt="Cricket pitch"
        className="pointer-events-none absolute bottom-[6%] left-1/2 h-[38%] w-[86%] -translate-x-1/2 object-contain"
      />

      {/* Layer 3: Bowler (left, facing right) */}
      <div
        className="pointer-events-none absolute bottom-[12%] h-[56%] aspect-square"
        style={{ left: `${bowlerX}%` }}
      >
        <SpriteAnimation
          src={bowlerSpec.src}
          frameCount={bowlerSpec.frameCount}
          frameDurationMs={bowlerSpec.durationMs}
          loop={stage !== "delivery"}
          resetKey={`${stage}-${triggerKey}`}
          onFrameChange={(idx) => {
            if (stage === "delivery" && idx === 3) {
              launchBallFlight();
            }
          }}
          ariaLabel="Bowler"
          className="h-full w-full"
        />
      </div>

      {/* Layer 4: Wickets (behind batter on right) */}
      <div className="pointer-events-none absolute bottom-[14%] right-[9%] h-[34%] w-[7%]">
        {wicketsBroken ? (
          <SpriteAnimation
            src={SPRITE_SPECS.wicketsBreaking.src}
            frameCount={SPRITE_SPECS.wicketsBreaking.frameCount}
            frameDurationMs={SPRITE_SPECS.wicketsBreaking.durationMs}
            frameOffsets={SPRITE_SPECS.wicketsBreaking.frameOffsets}
            loop={false}
            resetKey={`wicket-${triggerKey}`}
            ariaLabel="Wickets breaking"
            className="h-full w-full"
          />
        ) : (
          <img
            src={GAMEPLAY_ASSETS.wicketsStanding}
            alt="Standing wickets"
            className="h-full w-full object-contain object-bottom"
          />
        )}
      </div>

      {/* Layer 5: Batter (right, facing left) */}
      <div className="pointer-events-none absolute bottom-[12%] right-[13%] h-[58%] aspect-square">
        <SpriteAnimation
          src={batterSpec.src}
          frameCount={batterSpec.frameCount}
          frameDurationMs={batterSpec.durationMs}
          loop={batterAction === "idle"}
          resetKey={`${batterAction}-${triggerKey}`}
          ariaLabel="Batter"
          className="h-full w-full"
        />
      </div>

      {/* Layer 6: Animated Ball */}
      {ball.visible && (
        <img
          src={GAMEPLAY_ASSETS.ball}
          alt="Cricket ball"
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 object-contain sm:h-4 sm:w-4"
          style={{
            left: `${ball.xPct}%`,
            bottom: `${ball.yPct}%`,
            transform: `translate(-50%, 50%) scale(${ball.scale})`,
          }}
        />
      )}

      {/* Layer 7: Boundary Effects (Four / Six) */}
      {showEffect && (
        <img
          src={
            showEffect === "six"
              ? GAMEPLAY_ASSETS.effectSix
              : GAMEPLAY_ASSETS.effectFour
          }
          alt={showEffect === "six" ? "Six runs" : "Four runs"}
          className="pointer-events-none absolute left-1/2 top-3 h-16 w-auto -translate-x-1/2 object-contain sm:h-20"
        />
      )}

      {/* Layer 8: Toss Coin */}
      {stage === "toss" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#20251F]/25">
          <SpriteAnimation
            src={SPRITE_SPECS.tossCoin.src}
            frameCount={SPRITE_SPECS.tossCoin.frameCount}
            frameDurationMs={SPRITE_SPECS.tossCoin.durationMs}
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
