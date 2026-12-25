"use client";

import { Volume2, VolumeX } from "lucide-react";
import { APP_NAME, ConnectionState } from "@fanxi/shared";
import { LANGUAGES, type InfoModalTopic, type LanguageCode } from "@/config/game";

interface HeaderProps {
  socketStatus: ConnectionState;
  soundEnabled: boolean;
  onToggleSound: () => void;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onOpenModal: (topic: InfoModalTopic) => void;
}

export function Header({
  socketStatus,
  soundEnabled,
  onToggleSound,
  language,
  onChangeLanguage,
  onOpenModal,
}: HeaderProps) {
  const statusLabel =
    socketStatus === ConnectionState.CONNECTED
      ? "Live"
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
    <header className="border-b border-[#D6D2C5] py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-editorial text-xl font-semibold tracking-tight text-[#20251F]">
            {APP_NAME}
          </span>
          <span
            className="inline-flex items-center gap-1.5 border border-[#D6D2C5] bg-[#FCFAF4] px-2 py-0.5 text-[11px] font-medium text-[#65685F]"
            title="Real-time server connection status"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
            {statusLabel}
          </span>
        </div>

        <nav className="flex items-center gap-2 sm:gap-3 text-xs text-[#65685F]">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}
            title={soundEnabled ? "Sound: On" : "Sound: Off"}
            className="inline-flex items-center gap-1 border border-[#D6D2C5] bg-[#FCFAF4] px-2 py-1 text-[#20251F] transition-colors hover:border-[#20251F]/40"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#185440]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#65685F]" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? "Sound On" : "Muted"}</span>
          </button>

          <label className="sr-only" htmlFor="fanxi-language">
            Language
          </label>
          <select
            id="fanxi-language"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            className="border border-[#D6D2C5] bg-[#FCFAF4] px-2 py-1 text-xs text-[#20251F] focus:border-[#185440] focus:outline-none"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onOpenModal("how-to-play")}
            className="px-1.5 py-1 font-medium text-[#20251F] underline decoration-[#D6D2C5] underline-offset-4 transition-colors hover:text-[#185440] hover:decoration-[#185440]"
          >
            How to Play
          </button>
        </nav>
      </div>
    </header>
  );
}
