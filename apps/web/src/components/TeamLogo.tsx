"use client";

import { useState } from "react";
import type { IplTeam } from "@/config/teams";
import { cn } from "@/utils/cn";

interface TeamLogoProps {
  team: IplTeam;
  size?: "sm" | "md";
  className?: string;
}

export function TeamLogo({ team, size = "md", className }: TeamLogoProps) {
  const [hasError, setHasError] = useState(false);

  const dimensionClass = size === "sm" ? "h-6 w-6 text-[10px]" : "h-8 w-8 text-xs";

  if (hasError) {
    return (
      <span
        aria-label={team.fullName}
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

  return (
    <img
      src={team.logoPath}
      alt={team.shortName}
      onError={() => setHasError(true)}
      className={cn("shrink-0 object-contain", dimensionClass, className)}
    />
  );
}
