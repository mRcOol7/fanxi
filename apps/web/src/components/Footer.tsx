"use client";

import type { InfoModalTopic } from "@/config/game";

interface FooterProps {
  onOpenModal: (topic: InfoModalTopic) => void;
}

export function Footer({ onOpenModal }: FooterProps) {
  return (
    <footer className="border-t border-[#D6D2C5] py-6 text-xs text-[#65685F]">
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

      <p className="mt-3 leading-relaxed">
        FanXI is an independent fan platform and is not affiliated with, endorsed by, or connected
        to the Indian Premier League (IPL), the BCCI, or any individual franchise.
      </p>
    </footer>
  );
}
