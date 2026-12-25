"use client";

import { useState } from "react";
import type { IplTeam } from "@/config/teams";
import { cn } from "@/utils/cn";

interface TeamLogoProps {
  team: IplTeam;
  size?: "sm" | "md" | "lg";
  fallbackMode?: "none" | "monogram";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<TeamLogoProps["size"]>, string> = {
  sm: "h-6 w-6 text-[10px]",
  md: "h-8 w-8 sm:h-9 sm:w-9 text-[11px]",
  lg: "h-11 w-11 sm:h-14 sm:w-14 text-xs",
};

export function TeamLogo({
  team,
  size = "md",
  fallbackMode = "none",
  className,
}: TeamLogoProps) {
  const [hasError, setHasError] = useState(false);

  const dimensionClass = SIZE_CLASSES[size];

  if (team.hasLogo && !hasError) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center",
          dimensionClass,
          className,
        )}
      >
        <img
          src={team.logoPath}
          alt={team.shortName}
          onError={() => setHasError(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  if (fallbackMode === "none") {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center border border-[#D6D2C5] bg-[#F5F2E9] font-semibold tracking-tight text-[#20251F] tabular-nums",
        dimensionClass,
        className,
      )}
    >
      {team.shortName}
    </span>
  );
}
