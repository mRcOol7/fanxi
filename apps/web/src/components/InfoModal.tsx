"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { INFO_MODAL_CONTENT, type InfoModalTopic } from "@/config/game";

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

  const content = INFO_MODAL_CONTENT[topic];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-[#D6D2C5] bg-[#FCFAF4] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#D6D2C5] pb-3">
          <h2 id="info-modal-title" className="font-editorial text-xl font-semibold text-[#20251F]">
            {content.title}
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

        <div className="mt-4 space-y-4">
          {content.sections.map((section) => (
            <div key={section.heading}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#185440]">
                {section.heading}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#20251F]">{section.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end border-t border-[#D6D2C5] pt-3">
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
