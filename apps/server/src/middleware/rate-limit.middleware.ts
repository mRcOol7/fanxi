import type { NextFunction, Request, Response } from "express";
import { ensureRedisConnected, redis } from "../config/redis";
import { AppError } from "./error.middleware";

export interface RateLimitConfig {
  prefix: string;
  maxRequests: number;
  windowSeconds: number;
  keyMode: "ip" | "session" | "session_and_ip";
  message?: string;
}

export async function consumeRateLimit(params: {
  key: string;
  maxRequests: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  await ensureRedisConnected();
  const fullKey = `fanxi:rl:${params.key}`;
  const count = await redis.incr(fullKey);
  if (count === 1) {
    await redis.expire(fullKey, params.windowSeconds);
  }
  const ttl = await redis.ttl(fullKey);
  const retryAfterSeconds = ttl > 0 ? ttl : params.windowSeconds;
  const remaining = Math.max(0, params.maxRequests - count);

  return {
    allowed: count <= params.maxRequests,
    remaining,
    retryAfterSeconds,
  };
}

export function createRateLimiter(config: RateLimitConfig) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const playerId = req.playerContext?.playerId;

      let identifier = ip;
      if (config.keyMode === "session" && playerId) {
        identifier = `p:${playerId}`;
      } else if (config.keyMode === "session_and_ip" && playerId) {
        identifier = `p:${playerId}:ip:${ip}`;
      } else {
        identifier = `ip:${ip}`;
      }

      const result = await consumeRateLimit({
        key: `${config.prefix}:${identifier}`,
        maxRequests: config.maxRequests,
        windowSeconds: config.windowSeconds,
      });

      res.setHeader("X-RateLimit-Remaining", String(result.remaining));

      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        const baseMsg =
          config.message ?? "Too many requests. Please slow down.";
        throw new AppError(
          `${baseMsg} Please try again in ${result.retryAfterSeconds} seconds.`,
          429,
        );
      }

      next();
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }
      // Fail open on transient Redis issues for non-ranked read endpoints
      next();
    }
  };
}
