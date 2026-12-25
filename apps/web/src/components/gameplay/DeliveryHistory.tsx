"use client";

import type { PreviewDeliveryBall } from "@/features/gameplay/previewFixtures";
import { cn } from "@/utils/cn";

interface DeliveryHistoryProps {
  deliveries: readonly PreviewDeliveryBall[];
  latestBallIndex?: number;
}

export function DeliveryHistory({
  deliveries,
  latestBallIndex = -1,
}: DeliveryHistoryProps) {
  return (
    <section aria-label="Delivery History" className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
        Over
      </span>
      <div
        className={cn(
          "grid flex-1 gap-1.5",
          deliveries.length === 3
            ? "grid-cols-3 sm:max-w-[160px]"
            : "grid-cols-6 sm:max-w-xs",
        )}
      >
        {deliveries.map((ball, idx) => {
          const isWicket = ball.label === "W";
          const isBoundary = ball.label === "4" || ball.label === "6";
          const isPending = ball.label === "-";
          const isLatest = idx === latestBallIndex && !isPending;

          return (
            <div
              key={ball.ballNumber}
              className={cn(
                "flex h-7 items-center justify-center border text-xs font-semibold tabular-nums transition-all",
                isWicket
                  ? "border-[#AB422B] bg-[#AB422B]/10 text-[#AB422B]"
                  : isBoundary
                    ? "border-[#185440] bg-[#185440]/10 text-[#185440]"
                    : isPending
                      ? "border-[#D6D2C5] bg-transparent text-[#65685F]"
                      : "border-[#D6D2C5] bg-[#FCFAF4] text-[#20251F]",
                isLatest && "ring-1 ring-[#20251F] ring-offset-1 ring-offset-[#F5F2E9]",
              )}
            >
              {ball.label}
            </div>
          );
        })}
      </div>
    </section>
  );
}
