"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { ENV } from "@/config/env";
import type { InfoModalTopic } from "@/config/game";

interface FooterProps {
  onOpenModal: (topic: InfoModalTopic) => void;
}

export function Footer({ onOpenModal }: FooterProps) {
  const [shareNote, setShareNote] = useState<string | null>(null);

  const handleShareWebsite = async () => {
    const shareUrl =
      typeof window !== "undefined" ? window.location.origin : ENV.SITE_URL;
    const shareText =
      "Play FanXI — Brain Cricket. Pick your IPL team and face a rival fan.";

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "FanXI – IPL Fan Quiz & Multiplayer Cricket Game",
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareNote("Link copied");
      setTimeout(() => setShareNote(null), 2500);
    } catch {
      setShareNote(shareUrl);
    }
  };

  return (
    <footer className="border-t border-[#D6D2C5] py-6 text-xs text-[#65685F]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onOpenModal("how-to-play")}
            className="hover:text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4"
          >
            How to Play
          </button>
          <button
            type="button"
            onClick={() => onOpenModal("fair-play")}
            className="hover:text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4"
          >
            Fair Play
          </button>
          <button
            type="button"
            onClick={() => onOpenModal("privacy")}
            className="hover:text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4"
          >
            Privacy
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShareWebsite()}
            className="inline-flex items-center gap-1.5 border border-[#D6D2C5] bg-[#FCFAF4] px-2.5 py-1 text-xs font-medium text-[#20251F] transition-colors hover:border-[#185440] hover:text-[#185440]"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share FanXI</span>
          </button>
          {shareNote && (
            <span className="text-[11px] font-medium text-[#185440]">
              {shareNote}
            </span>
          )}
        </div>
      </div>

      <p className="mt-3 leading-relaxed">
        FanXI is an independent fan platform and is not affiliated with, endorsed by, or connected
        to the Indian Premier League (IPL), the BCCI, or any individual franchise.
      </p>
    </footer>
  );
}
