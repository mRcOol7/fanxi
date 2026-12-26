"use client";

import Link from "next/link";
import { APP_NAME, ConnectionState } from "@fanxi/shared";
import type { InfoModalTopic } from "@/config/game";

interface HeaderProps {
  socketStatus: ConnectionState;
  onlinePlayers: number | null;
  onOpenModal: (topic: InfoModalTopic) => void;
}

export function Header({
  socketStatus,
  onlinePlayers,
  onOpenModal,
}: HeaderProps) {
  const statusLabel =
    socketStatus === ConnectionState.CONNECTED
      ? onlinePlayers !== null
        ? `${onlinePlayers} online`
        : "Connected"
      : socketStatus === ConnectionState.CONNECTING
        ? "Connecting"
        : "Offline";

  const statusDotClass =
    socketStatus === ConnectionState.CONNECTED
      ? "bg-[#185440]"
      : socketStatus === ConnectionState.CONNECTING
        ? "bg-[#65685F]"
        : "bg-[#AB422B]";

  return (
    <header className="border-b border-[#D6D2C5] py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/brand/fanxi-crest.png"
              alt={`${APP_NAME} crest`}
              className="h-7 w-7 shrink-0 object-contain sm:h-9 sm:w-9"
            />
            <span className="font-editorial text-2xl font-bold tracking-tight text-[#20251F]">
              {APP_NAME}
            </span>
          </Link>
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium text-[#65685F] tabular-nums"
            title="Real-time server connection status"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
            {statusLabel}
          </span>
        </div>

        <nav
          aria-label="Primary"
          className="flex items-center gap-3 sm:gap-5 text-xs text-[#65685F]"
        >
          <Link
            href="/history"
            className="hidden sm:inline-flex min-h-[32px] items-center font-medium text-[#20251F] transition-colors hover:text-[#185440]"
          >
            History
          </Link>
          <Link
            href="/hall-of-fame"
            className="hidden sm:inline-flex min-h-[32px] items-center font-medium text-[#20251F] transition-colors hover:text-[#185440]"
          >
            Hall of Fame
          </Link>
          <button
            type="button"
            onClick={() => onOpenModal("how-to-play")}
            className="min-h-[32px] whitespace-nowrap px-1 font-medium text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4 transition-colors hover:text-[#185440] hover:decoration-[#185440]"
          >
            How to Play
          </button>
        </nav>
      </div>
    </header>
  );
}
