import { createHash, randomUUID } from "crypto";
import { env } from "../config/env";
import { ensureRedisConnected, redis } from "../config/redis";
import { AppError } from "../middleware/error.middleware";

export const TURNSTILE_VERIFICATION_TTL_SECONDS = 30 * 60; // 30 minutes
export const TURNSTILE_EXPECTED_ACTION = "ranked_matchmaking";

const VERIFIED_KEY_PREFIX = "fanxi:turnstile:verified:";
const USED_TOKEN_PREFIX = "fanxi:turnstile:used:";
const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function isTestSecretKey(key: string): boolean {
  return (
    key.startsWith("1x00000000000000000000") ||
    key.startsWith("2x00000000000000000000") ||
    key.startsWith("3x00000000000000000000")
  );
}

export function isTurnstileProductionMisconfigured(): boolean {
  if (env.NODE_ENV !== "production") return false;
  if (!env.TURNSTILE_ENABLED) return true;
  if (!env.TURNSTILE_SECRET_KEY || isTestSecretKey(env.TURNSTILE_SECRET_KEY)) {
    return true;
  }
  return false;
}

export async function getTurnstileVerificationStatus(playerId: string): Promise<{
  enabled: boolean;
  verified: boolean;
  expiresAtMs: number | null;
  available: boolean;
}> {
  if (isTurnstileProductionMisconfigured()) {
    return {
      enabled: true,
      verified: false,
      expiresAtMs: null,
      available: false,
    };
  }

  if (!env.TURNSTILE_ENABLED && env.NODE_ENV !== "production") {
    return {
      enabled: false,
      verified: true,
      expiresAtMs: null,
      available: true,
    };
  }

  await ensureRedisConnected();
  const ttl = await redis.ttl(`${VERIFIED_KEY_PREFIX}${playerId}`);
  if (ttl > 0) {
    return {
      enabled: true,
      verified: true,
      expiresAtMs: Date.now() + ttl * 1000,
      available: true,
    };
  }

  return {
    enabled: true,
    verified: false,
    expiresAtMs: null,
    available: true,
  };
}

export async function assertTurnstileVerifiedForRanked(
  playerId: string,
): Promise<void> {
  if (isTurnstileProductionMisconfigured()) {
    throw new AppError(
      "Human verification is temporarily unavailable. Ranked matchmaking is paused.",
      503,
    );
  }

  if (!env.TURNSTILE_ENABLED && env.NODE_ENV !== "production") {
    return;
  }

  await ensureRedisConnected();
  const exists = await redis.exists(`${VERIFIED_KEY_PREFIX}${playerId}`);
  if (!exists) {
    throw new AppError(
      "Complete human verification before joining ranked matchmaking.",
      403,
    );
  }
}

export async function verifyTurnstileToken(params: {
  playerId: string;
  token: string;
  remoteIp?: string;
}): Promise<{ verified: true; expiresAtMs: number }> {
  if (isTurnstileProductionMisconfigured()) {
    throw new AppError(
      "Human verification is not configured for production.",
      503,
    );
  }

  if (!env.TURNSTILE_ENABLED && env.NODE_ENV !== "production") {
    return {
      verified: true,
      expiresAtMs: Date.now() + TURNSTILE_VERIFICATION_TTL_SECONDS * 1000,
    };
  }

  const trimmedToken = params.token.trim();
  if (!trimmedToken || trimmedToken.length > 2048) {
    throw new AppError("Invalid verification token.", 400);
  }

  await ensureRedisConnected();

  // Prevent token replay atomically
  const tokenHash = createHash("sha256").update(trimmedToken).digest("hex");
  const replayClaimed = await redis.set(
    `${USED_TOKEN_PREFIX}${tokenHash}`,
    params.playerId,
    "EX",
    3600,
    "NX",
  );
  if (replayClaimed !== "OK") {
    throw new AppError(
      "Verification token has already been used. Please verify again.",
      400,
    );
  }

  let siteverifyData: {
    success?: boolean;
    hostname?: string;
    action?: string;
    "error-codes"?: string[];
  };

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: env.TURNSTILE_SECRET_KEY,
        response: trimmedToken,
        ...(params.remoteIp ? { remoteip: params.remoteIp } : {}),
        idempotency_key: randomUUID(),
      }),
    });

    if (!response.ok) {
      throw new AppError(
        "Human verification service is temporarily unavailable.",
        503,
      );
    }

    siteverifyData = (await response.json()) as typeof siteverifyData;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      "Unable to reach human verification service. Ranked matchmaking is unavailable.",
      503,
    );
  }

  if (!siteverifyData.success) {
    throw new AppError("Human verification failed. Please try again.", 400);
  }

  // Validate action if returned (note: Cloudflare test keys may omit or echo action)
  if (
    siteverifyData.action &&
    siteverifyData.action !== TURNSTILE_EXPECTED_ACTION
  ) {
    throw new AppError("Verification action mismatch.", 400);
  }

  // Validate hostname
  const allowedHostnames = env.TURNSTILE_EXPECTED_HOSTNAMES.split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  if (
    env.NODE_ENV !== "production" &&
    isTestSecretKey(env.TURNSTILE_SECRET_KEY)
  ) {
    allowedHostnames.push("example.com");
  }

  if (
    siteverifyData.hostname &&
    !allowedHostnames.includes(siteverifyData.hostname.toLowerCase())
  ) {
    throw new AppError("Verification hostname mismatch.", 400);
  }

  const expiresAtMs = Date.now() + TURNSTILE_VERIFICATION_TTL_SECONDS * 1000;
  await redis.set(
    `${VERIFIED_KEY_PREFIX}${params.playerId}`,
    JSON.stringify({ verifiedAtMs: Date.now() }),
    "EX",
    TURNSTILE_VERIFICATION_TTL_SECONDS,
  );

  return { verified: true, expiresAtMs };
}
