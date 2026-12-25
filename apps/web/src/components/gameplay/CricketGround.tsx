"use client";

import { OptionalAssetImage } from "@/components/OptionalAssetImage";
import type { PreviewPhase, PreviewRole } from "@/features/gameplay/previewFixtures";
import { cn } from "@/utils/cn";

interface CricketGroundProps {
  phase: PreviewPhase;
  role: PreviewRole;
  resultLabel: string;
}

export function CricketGround({ phase, role, resultLabel }: CricketGroundProps) {
  const isResult = phase === "delivery_result";

  return (
    <section
      aria-label="Cricket Ground"
      className="relative h-[148px] w-full overflow-hidden border border-[#D6D2C5] bg-[#ECE7D8] sm:h-[188px]"
    >
      {/* Layer 1: Stadium / Ground Background */}
      <OptionalAssetImage
        src="/assets/gameplay/ground-bg.png"
        alt="Cricket ground"
        className="absolute inset-0 h-full w-full object-cover"
      />

      {/* Layer 2: Cricket Pitch */}
      <OptionalAssetImage
        src="/assets/gameplay/pitch.png"
        alt="Cricket pitch"
        className="absolute inset-x-0 bottom-0 mx-auto h-3/4 w-4/5 object-contain"
      />

      {/* Compact Stage Layout (Broadcast Angled Side-View Slots) */}
      <div className="relative z-10 flex h-full flex-col justify-between p-2.5 sm:p-3">
        <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-[#65685F]">
          <span>Cricket Ground Stage</span>
          <span>
            {role === "batting" ? "Camera: Batter View" : "Camera: Bowler View"}
          </span>
        </div>

        {/* Character & Prop Anchor Slots (text placeholders until PNG sprites are supplied) */}
        <div className="flex items-end justify-between gap-2 px-2 pb-1 sm:px-6">
          <div className="border border-dashed border-[#65685F]/45 bg-[#FCFAF4]/80 px-2 py-1 text-[10px] font-medium text-[#20251F]">
            [Bowler: {phase === "question_active" ? "delivery" : "idle"}]
          </div>

          <div className="border border-dashed border-[#185440]/50 bg-[#FCFAF4]/85 px-2 py-0.5 text-[10px] font-medium text-[#185440]">
            [Ball]
          </div>

          <div className="flex items-end gap-1.5">
            <div className="border border-dashed border-[#65685F]/45 bg-[#FCFAF4]/80 px-2 py-1 text-[10px] font-medium text-[#20251F]">
              [Batter: {isResult ? "shot" : "idle"}]
            </div>
            <div className="border border-dashed border-[#65685F]/45 bg-[#FCFAF4]/80 px-1.5 py-1 text-[10px] font-medium text-[#65685F]">
              [Wickets]
            </div>
          </div>
        </div>

        <div className="text-center text-[10px] text-[#65685F]">
          Neutral-uniform sprite slots ready in <code>public/assets/gameplay/</code>
        </div>
      </div>

      {/* Boundary / Wicket Result Overlay */}
      {isResult && (
        <div
          className={cn(
            "absolute inset-x-0 top-1/2 z-20 mx-auto w-fit -translate-y-1/2 border px-4 py-1.5 text-center shadow-sm",
            resultLabel.includes("W")
              ? "border-[#AB422B] bg-[#FCFAF4] text-[#AB422B]"
              : "border-[#185440] bg-[#FCFAF4] text-[#185440]",
          )}
        >
          <span className="font-editorial text-lg font-bold">{resultLabel}</span>
        </div>
      )}
    </section>
  );
}
