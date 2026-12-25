"use client";

import { useEffect } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import {
  HOW_TO_PLAY_RULES,
  INFO_MODAL_CONTENT,
  SCORING_MATRIX,
  type InfoModalTopic,
} from "@/config/game";

interface InfoModalProps {
  topic: InfoModalTopic | null;
  onClose: () => void;
}

export function InfoModal({ topic, onClose }: InfoModalProps) {
  useEffect(() => {
    if (!topic) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [topic, onClose]);

  if (!topic) return null;

  const isHowToPlay = topic === "how-to-play";
  const title = isHowToPlay ? "How to Play Brain Cricket" : INFO_MODAL_CONTENT[topic].title;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/40 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto border border-[#D6D2C5] bg-[#FCFAF4] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#D6D2C5] pb-3">
          <h2 id="info-modal-title" className="font-editorial text-xl font-semibold text-[#20251F]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-[#65685F] hover:text-[#20251F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isHowToPlay ? (
          <div className="mt-4 space-y-4 text-sm text-[#20251F]">
            <div className="flex justify-center">
              <img
                src="/assets/illustrations/brain-cricket-emblem.png"
                alt="Brain Cricket illustration"
                className="h-24 w-auto object-contain sm:h-28"
              />
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#185440]">
                Scoring Matrix
              </h3>
              <div className="mt-2 overflow-x-auto border border-[#D6D2C5]">
                <table className="w-full border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#D6D2C5] bg-[#F5F2E9] text-[#65685F]">
                      <th className="px-2.5 py-2 font-semibold">Batter</th>
                      <th className="px-2.5 py-2 font-semibold">Bowler</th>
                      <th className="px-2.5 py-2 text-center font-semibold">Defensive</th>
                      <th className="px-2.5 py-2 text-center font-semibold">Balanced</th>
                      <th className="px-2.5 py-2 text-center font-semibold">Aggressive</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6D2C5]">
                    {SCORING_MATRIX.map((row) => (
                      <tr key={`${row.batter}-${row.bowler}`}>
                        <td className="px-2.5 py-2 font-medium">{row.batter}</td>
                        <td className="px-2.5 py-2">{row.bowler}</td>
                        <td className="px-2.5 py-2 text-center font-semibold">{row.defensive}</td>
                        <td
                          className={`px-2.5 py-2 text-center font-semibold ${
                            row.balanced === "W" ? "text-[#AB422B]" : ""
                          }`}
                        >
                          {row.balanced}
                        </td>
                        <td
                          className={`px-2.5 py-2 text-center font-semibold ${
                            row.aggressive === "W" ? "text-[#AB422B]" : ""
                          }`}
                        >
                          {row.aggressive}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#185440]">
                Match Rules
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#20251F]">
                {HOW_TO_PLAY_RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {INFO_MODAL_CONTENT[topic].sections.map((section) => (
              <div key={section.heading}>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#185440]">
                  {section.heading}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#20251F]">{section.body}</p>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#D6D2C5] pt-3">
          {isHowToPlay ? (
            <Link
              href="/how-to-play"
              onClick={onClose}
              className="bg-[#185440] px-3.5 py-1.5 text-xs font-medium text-[#FCFAF4] hover:opacity-95"
            >
              Interactive Rules &amp; Tutorial
            </Link>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="border border-[#D6D2C5] bg-[#F5F2E9] px-4 py-1.5 text-xs font-medium text-[#20251F] hover:border-[#20251F]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
