const isProd = process.env.NODE_ENV === "production";

export const ENV = {
  API_URL:
    process.env.NEXT_PUBLIC_API_URL !== undefined
      ? process.env.NEXT_PUBLIC_API_URL
      : isProd
        ? ""
        : "http://localhost:4000",
  SOCKET_URL:
    process.env.NEXT_PUBLIC_SOCKET_URL !== undefined
      ? process.env.NEXT_PUBLIC_SOCKET_URL
      : isProd
        ? ""
        : "http://localhost:4000",
  SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  TURNSTILE_SITE_KEY:
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "1x00000000000000000000AA",
} as const;
