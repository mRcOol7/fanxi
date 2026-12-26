# FanXI — Brain Cricket

**Real-time anonymous multiplayer trivia cricket for IPL fans.**  
Live app: [https://fanxi-npz6.onrender.com](https://fanxi-npz6.onrender.com)

Pick your favourite IPL franchise, face a rival fan online, and play cricket with your knowledge. No registration, nicknames, or mandatory login required.

---

## How Brain Cricket Works

- **Format**: 2 players, 2 innings, **6 balls** and **2 wickets** per innings (with up to 3 three-ball **Super Overs** on tied scores).
- **Simultaneous Deliveries**: Both players receive the same question with independently shuffled options. Answer speed does not affect runs—only correctness and strategy.
- **Batting Strategies**: Before each ball, the batter chooses **Defensive** (max 2 per innings), **Balanced**, or **Aggressive**:

| Batter | Bowler | Defensive | Balanced | Aggressive |
| :--- | :--- | :---: | :---: | :---: |
| Correct | Correct | 1 | 2 | 3 |
| Correct | Wrong | 2 | 4 | 6 |
| Wrong | Correct | 0 | W | W |
| Wrong | Wrong | 0 | 0 | W |

- **13 Categories** across **Standard** (10s) and **Advanced** (15s) difficulties: `Mixed`, `General Knowledge`, `Indian GK`, `Mathematics`, `Science`, `Geography`, `History`, `Technology`, `Reasoning`, `Entertainment`, `Sports`, `Cricket`, and `IPL`.

---

## Key Features

- **Anonymous Identity**: Automatic server-generated HTTP-only session cookies with CSRF protection and permanent public fan numbers (e.g., `CSK Fan #73024`).
- **Ranked Matchmaking (`Play a Stranger`)**: Real-time Redis queue matching rival fans across different IPL teams with expanding Elo windows.
- **Private Friend Rooms (`Play a Friend`)**: 6-character room codes, shareable links, QR codes, and same-team support (unranked).
- **Unranked Practice**: Play against Beginner, Intermediate, or Expert computer opponents.
- **Elo Ratings & Leaderboards**:
  - Permanent per-category individual Elo ratings.
  - Global IPL franchise standings across **Season**, **This Week**, and **All Time** (IST), plus **Hall of Fame**, **Top Fans**, and **Head-to-Head Rivals**.
- **Personal Match History & Scorecards**: Private match archive, rating progression chart, ball-by-ball review, question reporting, and downloadable PNG result cards.

---

## Architecture & Tech Stack

```text
fanxi/
  apps/
    web/          # Next.js 15 (App Router), TypeScript, Tailwind CSS, Socket.IO client
    server/       # Express, Socket.IO, Prisma ORM, game engine & matchmaking
  packages/
    shared/       # Shared types, constants, and socket event contracts
  Dockerfile      # Multi-stage production build (single-port web + API + WS)
  render.yaml     # Render Blueprint (Web Service + Free Key Value)
  neon.ts         # Neon branch & Postgres configuration
```

- **Frontend**: Next.js 15, React, TypeScript, Tailwind CSS, Lucide Icons, Motion
- **Backend**: Node.js 22, Express, Socket.IO, Zod, Pino-style structured logging
- **Data**: PostgreSQL (Neon in production) via Prisma ORM + Redis (Render Key Value in production) via `ioredis`

---

## Local Development Setup

### Prerequisites

- **Node.js** 20+ (22 LTS recommended)
- **pnpm** (`12.x`)
- **Docker & Docker Compose** (for local PostgreSQL and Redis)

### Steps

1. Copy environment variables:

```bash
cp .env.example .env
cp .env.example apps/server/.env
cp .env.example apps/web/.env.local
```

2. Start local PostgreSQL and Redis:

```bash
pnpm services:up
```

3. Install dependencies and build `@fanxi/shared`:

```bash
pnpm install
pnpm --filter @fanxi/shared build
```

4. Generate Prisma client, apply migrations, and seed questions:

```bash
pnpm db:generate
pnpm db:migrate
pnpm questions:import-production
```

5. Start both apps in development mode:

```bash
pnpm dev
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`
- Health check: `http://localhost:4000/api/health`

---

## Production Deployment (Render + Neon)

FanXI runs as a single Dockerized web service (`SERVE_WEB=true`) serving Next.js, Express, and Socket.IO on one port:

- **Database**: Neon PostgreSQL (`DATABASE_URL` pooled for runtime, `DATABASE_URL_UNPOOLED` direct for `prisma migrate deploy`).
- **Cache / Realtime State**: Render Key Value (`REDIS_URL`).
- **Blueprint**: Deploy directly from [render.yaml](render.yaml) and configure the required variables listed in [.env.production.example](.env.production.example).

---

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Run web and server in development mode |
| `pnpm build` | Build `@fanxi/shared`, `@fanxi/web`, and `@fanxi/server` |
| `pnpm start` | Start the compiled production server (`apps/server/dist/index.js`) |
| `pnpm typecheck` | Run TypeScript checks across all workspaces |
| `pnpm db:generate` | Generate Prisma client |
| `pnpm db:migrate` | Run development Prisma migrations |
| `pnpm db:migrate:deploy` | Apply production Prisma migrations |
| `pnpm questions:stats` | Print question bank counts and category readiness |
| `pnpm questions:import-production` | Idempotently import approved questions into PostgreSQL |
| `pnpm services:up` / `pnpm services:down` | Start or stop local Docker PostgreSQL and Redis |

---

## Disclaimer

FanXI is an independent fan project and is not affiliated with, endorsed by, or connected to the Indian Premier League (IPL), the Board of Control for Cricket in India (BCCI), or any individual franchise.
