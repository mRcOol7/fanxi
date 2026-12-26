import dotenv from "dotenv";
import path from "path";
import { z } from "zod";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://fanxi:fanxi_dev_password@localhost:5432/fanxi?schema=public"),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  DIRECT_DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  SESSION_SECRET: z
    .string()
    .min(16)
    .default("fanxi-dev-session-secret-change-in-production"),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
  SERVE_WEB: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  TURNSTILE_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  TURNSTILE_SECRET_KEY: z
    .string()
    .default("1x0000000000000000000000000000000AA"),
  TURNSTILE_EXPECTED_HOSTNAMES: z.string().default("localhost,127.0.0.1"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === "production") {
  const missingOrUnsafe: string[] = [];
  if (
    env.SESSION_SECRET === "fanxi-dev-session-secret-change-in-production" ||
    env.SESSION_SECRET.length < 32
  ) {
    missingOrUnsafe.push("SESSION_SECRET (must be >= 32 chars and non-default)");
  }
  if (env.DATABASE_URL.includes("fanxi_dev_password")) {
    missingOrUnsafe.push("DATABASE_URL (must be production PostgreSQL URL)");
  }
  if (!process.env.REDIS_URL) {
    missingOrUnsafe.push("REDIS_URL");
  }
  if (!process.env.CORS_ORIGIN) {
    missingOrUnsafe.push("CORS_ORIGIN");
  }
  if (missingOrUnsafe.length > 0) {
    console.error(
      "Fatal production configuration error. Missing or unsafe env vars:",
      missingOrUnsafe.join(", "),
    );
    process.exit(1);
  }
}
