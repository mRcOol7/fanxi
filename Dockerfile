# Multi-stage production Dockerfile for FanXI (Render Free Tier optimized)
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.30.1
WORKDIR /app

# 1. Install dependencies & build monorepo
FROM base AS builder
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json

RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/server apps/server
COPY apps/web apps/web

ARG NEXT_PUBLIC_SITE_URL=https://fanxi.onrender.com
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NODE_ENV=production

RUN pnpm --filter @fanxi/server exec prisma generate
RUN pnpm build

# 2. Lean runtime image
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV SERVE_WEB=true
ENV PORT=10000
ENV NODE_OPTIONS=--max-old-space-size=384

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/apps/server ./apps/server
COPY --from=builder /app/apps/web ./apps/web

EXPOSE 10000

# Run migrations (using DIRECT_DATABASE_URL when provided) and start single-port server
CMD ["sh", "-c", "DATABASE_URL=\"${DIRECT_DATABASE_URL:-$DATABASE_URL}\" npx --prefix apps/server prisma migrate deploy && node apps/server/dist/index.js"]
