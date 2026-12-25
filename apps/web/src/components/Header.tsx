"use client";

import { Volume2, VolumeX } from "lucide-react";
import { APP_NAME, ConnectionState } from "@fanxi/shared";
import { LANGUAGES, type InfoModalTopic, type LanguageCode } from "@/config/game";

interface HeaderProps {
  socketStatus: ConnectionState;
  onlinePlayers: number | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onOpenModal: (topic: InfoModalTopic) => void;
}

export function Header({
  socketStatus,
  onlinePlayers,
  soundEnabled,
  onToggleSound,
  language,
  onChangeLanguage,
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
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/brand/fanxi-crest.png"
            alt={`${APP_NAME} crest`}
            className="h-7 w-7 shrink-0 object-contain sm:h-9 sm:w-9"
          />
          <span className="font-editorial text-2xl font-bold tracking-tight text-[#20251F]">
            {APP_NAME}
          </span>
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#65685F]"
            title="Real-time server connection status"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
            {statusLabel}
          </span>
        </div>

        <nav className="flex items-center gap-2.5 sm:gap-3.5 text-xs text-[#65685F]">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}
            title={soundEnabled ? "Sound: On" : "Sound: Off"}
            className="inline-flex min-h-[32px] items-center gap-1 px-1 text-[#20251F] transition-colors hover:text-[#185440]"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#185440]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#65685F]" />
            )}
          </button>

          <label className="sr-only" htmlFor="fanxi-language">
            Language
          </label>
          <select
            id="fanxi-language"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            className="min-h-[32px] bg-transparent px-1 text-xs font-medium text-[#20251F] focus:outline-none cursor-pointer"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code} className="bg-[#FCFAF4]">
                {lang.label}
              </option>
            ))}
          </select>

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
