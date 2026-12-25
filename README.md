# FanXI

Real-time anonymous multiplayer Brain Cricket for IPL fans.

## Prerequisites

- Node.js (v20+ recommended)
- pnpm
- Docker & Docker Compose (for local PostgreSQL and Redis)

## Local Setup

1. Copy environment variables:

```bash
cp .env.example .env
cp .env.example apps/server/.env
cp .env.example apps/web/.env.local
```

2. Start PostgreSQL and Redis:

```bash
pnpm services:up
```

3. Install dependencies and build shared package:

```bash
pnpm install
pnpm --filter @fanxi/shared build
```

4. Generate Prisma client:

```bash
pnpm db:generate
```

5. Run frontend and backend simultaneously:

```bash
pnpm dev
```

- Frontend: http://localhost:3000
- Backend: http://localhost:4000
- Health check: http://localhost:4000/api/health

## Useful Commands

- `pnpm build` — Build all packages and apps
- `pnpm typecheck` — Type-check all packages and apps
- `pnpm db:generate` — Generate Prisma client
- `pnpm db:migrate` — Run Prisma migrations
- `pnpm services:up` — Start PostgreSQL and Redis containers
- `pnpm services:down` — Stop PostgreSQL and Redis containers
