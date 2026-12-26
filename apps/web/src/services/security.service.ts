import { ENV } from "@/config/env";

export interface TurnstileStatusResponse {
  enabled: boolean;
  verified: boolean;
  expiresAtMs: number | null;
  available: boolean;
}

export async function fetchTurnstileStatus(): Promise<TurnstileStatusResponse> {
  const response = await fetch(`${ENV.API_URL}/api/security/turnstile/status`, {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Unable to check human verification status.");
  }
  return response.json() as Promise<TurnstileStatusResponse>;
}

export async function verifyTurnstileApi(
  token: string,
  csrfToken: string,
): Promise<{ verified: true; expiresAtMs: number }> {
  const response = await fetch(`${ENV.API_URL}/api/security/turnstile/verify`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify({ token }),
  });

  if (!response.ok) {
    let message = "Human verification failed.";
    try {
      const data = (await response.json()) as { message?: string };
      if (data.message) message = data.message;
    } catch {}
    throw new Error(message);
  }

  return response.json() as Promise<{ verified: true; expiresAtMs: number }>;
}
