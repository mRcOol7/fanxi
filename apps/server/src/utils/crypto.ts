import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { env } from "../config/env";

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateCsrfToken(sessionToken: string): string {
  return createHmac("sha256", env.SESSION_SECRET)
    .update(`csrf:${sessionToken}`)
    .digest("base64url");
}

export function verifyCsrfToken(sessionToken: string, providedToken: string): boolean {
  if (!sessionToken || !providedToken) return false;
  const expected = generateCsrfToken(sessionToken);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(providedToken, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
