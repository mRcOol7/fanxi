"use client";

import { useEffect, useRef, useState } from "react";
import { ENV } from "@/config/env";
import { verifyTurnstileApi } from "@/services/security.service";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: "light" | "dark" | "auto";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

interface TurnstileGateProps {
  csrfToken: string;
  onVerified: (expiresAtMs: number) => void;
  onCancel?: () => void;
}

let scriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error("Unable to load human verification widget.")),
      );
      return;
    }

    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error("Unable to load human verification widget."));
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export function TurnstileGate({
  csrfToken,
  onVerified,
  onCancel,
}: TurnstileGateProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [statusText, setStatusText] = useState<string>(
    "Completing quick human verification for ranked play…",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void loadTurnstileScript()
      .then(() => {
        if (!active || !containerRef.current || !window.turnstile) return;

        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: ENV.TURNSTILE_SITE_KEY,
          action: "ranked_matchmaking",
          theme: "light",
          callback: async (token: string) => {
            if (!active) return;
            setError(null);
            setStatusText("Verifying…");
            try {
              const res = await verifyTurnstileApi(token, csrfToken);
              if (!active) return;
              onVerified(res.expiresAtMs);
            } catch (err) {
              if (!active) return;
              setError(
                err instanceof Error
                  ? err.message
                  : "Verification failed. Please retry.",
              );
              if (widgetIdRef.current && window.turnstile) {
                window.turnstile.reset(widgetIdRef.current);
              }
            }
          },
          "expired-callback": () => {
            if (!active) return;
            setError("Verification expired. Please verify again.");
          },
          "error-callback": () => {
            if (!active) return;
            setError("Verification challenge failed. Please try again.");
          },
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Verification widget could not be loaded.",
        );
      });

    return () => {
      active = false;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {}
        widgetIdRef.current = null;
      }
    };
  }, [csrfToken, onVerified]);

  return (
    <div className="border border-[#D6D2C5] bg-[#FCFAF4] p-3 text-xs space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-[#20251F]">{statusText}</span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-[11px] text-[#65685F] hover:text-[#20251F] underline"
          >
            Cancel
          </button>
        )}
      </div>
      <div ref={containerRef} />
      {error && <p className="text-[11px] text-[#AB422B]">{error}</p>}
    </div>
  );
}
