"use client";

import { useEffect, useState } from "react";
import type { IplTeam } from "@/config/teams";
import { cn } from "@/utils/cn";

interface TeamLogoProps {
  team: IplTeam;
  size?: "sm" | "md";
  fallbackMode?: "none" | "monogram";
  className?: string;
}

export function TeamLogo({
  team,
  size = "md",
  fallbackMode = "none",
  className,
}: TeamLogoProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const probe = new window.Image();
    probe.onload = () => {
      if (active) setLoadedSrc(team.logoPath);
    };
    probe.onerror = () => {
      if (active) setLoadedSrc(null);
    };
    probe.src = team.logoPath;

    return () => {
      active = false;
    };
  }, [team.logoPath]);

  const dimensionClass = size === "sm" ? "h-6 w-6 text-[10px]" : "h-7 w-7 text-[11px]";

  if (loadedSrc) {
    return (
      <img
        src={loadedSrc}
        alt={team.shortName}
        className={cn("shrink-0 object-contain", dimensionClass, className)}
      />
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
