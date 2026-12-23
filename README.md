# Krikbuzz Live

Real-time cricket intelligence platform powered by **Sportmonks Cricket API v2.0**, built with **Next.js 16** (static export), **Tailwind CSS v4**, **Fastify**, **WebSockets**, and **PostgreSQL** (with **PGlite** WASM fallback for local Windows development).

> **Strict Real-Data Policy:** No mock matches, fake scores, dummy players, or fabricated commentary. When no real match is in play, live commentary and interactive match-day panels (`Predict`, `Table`, `Chat`, `Ask`) automatically enter standby mode instead of replaying completed matches.

---

## Architecture

- **`frontend/`** — Next.js 16.5.3 App Router (`output: 'export'`), TypeScript, Tailwind CSS v4, Krikbuzz Live blue light/dark theme (`#1677C8` / `#101D30`).
  - Types are imported **only** from `backend/src/contract.ts` via `frontend/src/lib/types.ts`.
  - Routes (static-export compatible): `/`, `/live`, `/results`, `/upcoming`, `/series`, `/teams`, `/team?id=...`, `/players`, `/player?id=...`, `/rankings`, `/match?id=...`, `/search?q=...`, `/auth`.
- **`backend/`** — Fastify 5 API + `ws` WebSocket server + Sportmonks v2.0 integration layer with response caching and token redaction.
  - Auth: Google OAuth (`POST /api/auth/google`, verified via Google JWKS with `jose`) + backend email/password & RBAC (`fan` / `admin`).
  - Storage: PostgreSQL via `pg` or local embedded PGlite (`USE_PGLITE=true`, stored in gitignored `backend/.pglite/`).
  - Live polling: Checks `/livescores` every 60s in `liveOnly` mode; streams ball-by-ball updates and activates `Predict`, `Table`, `Chat`, and `Ask` only when a real match is live.

---

## Environment Variables (Names Only)

Do **not** commit secret files (`.env` and `.env.local` are gitignored).

### `backend/.env`
- `PORT` — API/WebSocket port (default `4000`)
- `DATABASE_URL` — PostgreSQL connection string (when not using PGlite)
- `USE_PGLITE` — Set `true` for local embedded PostgreSQL via PGlite
- `JWT_SECRET` — Signing secret for session JWTs
- `CORS_ORIGIN` — Allowed frontend origin(s), comma-separated
- `GOOGLE_CLIENT_ID` — Google OAuth Web Client ID for verifying ID tokens
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` — Optional seed credentials for `seed:admin`
- `SPORTMONKS_API_KEY` — Sportmonks Cricket API v2.0 token (backend-only, never exposed to frontend)

### `frontend/.env.local`
- `NEXT_PUBLIC_API_URL` — Backend URL (e.g. `http://localhost:4000`, empty in same-origin prod)
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` — Public Google OAuth Web Client ID (same Client ID as backend)

---

## Local Development (Windows PowerShell)

Use `npm.cmd` on Windows if PowerShell execution policy blocks `npm.ps1`.

### 1. Start Backend (`http://localhost:4000`)
```powershell
npm.cmd --prefix backend run start
```

### 2. Start Frontend (`http://localhost:3000`)
```powershell
npm.cmd --prefix frontend run dev
```

### 3. Production Static Export Build
```powershell
npm.cmd --prefix frontend run build
```

---

## Deploy on GCP Compute Engine (Docker + Postgres on Disk)

This repository deploys cleanly onto a single **Google Compute Engine (GCE) VM** using [docker-compose.yml](docker-compose.yml), [Dockerfile](Dockerfile), and [Caddyfile](Caddyfile):

- **`db`** — PostgreSQL 17 with data stored directly on the VM disk (`./data/postgres`, or set `PGDATA_DIR` to an attached persistent disk mount like `/mnt/disks/pgdata/postgres`).
- **`app`** — Single container running Fastify API, WebSocket (`/ws`), and the built Next.js static export (`/app/frontend/out`).
- **`caddy`** — Automatic HTTPS reverse proxy (ports `80` / `443`) with WebSocket upgrade support.

### 1. Create a Compute Engine VM
- **Machine:** `e2-micro` or `e2-small` (Ubuntu 22.04/24.04 LTS, 20–30 GB persistent disk)
- **Region:** `asia-south1` (Mumbai)
- **Firewall:** Enable **Allow HTTP traffic** (`80`) and **Allow HTTPS traffic** (`443`).

### 2. Install Docker & Clone Repo on the VM
```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-plugin git
sudo usermod -aG docker $USER
# Log out & back in, then clone your repo:
git clone <YOUR_REPO_URL> krikbuzz-live
cd krikbuzz-live
```

### 3. Configure `.env` on the VM (Never commit `.env`)
```bash
cp .env.example .env
nano .env
```
Fill in `DOMAIN`, `CORS_ORIGIN`, `POSTGRES_PASSWORD` (use alphanumeric/hex, e.g. `openssl rand -hex 24`), `JWT_SECRET` (`openssl rand -hex 32`), `SPORTMONKS_API_KEY`, and `GOOGLE_CLIENT_ID`.
*(For temporary HTTP-only testing with the VM IP before attaching a domain, set `DOMAIN=:80` and `CORS_ORIGIN=http://<VM_IP>`.)*

### 4. Start All Containers
```bash
mkdir -p data/postgres
docker compose up -d --build
docker compose ps
docker compose logs -f app
```
Tables are created automatically on first startup from `backend/src/db/schema.sql`.

### 5. Google OAuth
In Google Cloud Console → **APIs & Services → Credentials → OAuth 2.0 Client ID**, add `https://<YOUR_DOMAIN>` under **Authorized JavaScript origins**.

### Backups
All Postgres data lives on disk at `./data/postgres` (or `$PGDATA_DIR`):
```bash
docker compose exec -T db pg_dump -U krikbuzz krikbuzz > backup.sql
```

---

## Verification & Tests

```powershell
# Backend typecheck + unit & integration tests (PGlite)
npm.cmd --prefix backend run typecheck
npm.cmd --prefix backend run test

# Frontend typecheck + unit/component tests
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run test

# Playwright E2E (uses installed Google Chrome by default; set PLAYWRIGHT_CHANNEL to override)
npm.cmd --prefix frontend run test:e2e
```

---

## API Overview

### Real Cricket Data (`/api/cricket/*`)
- `GET /api/cricket/live` — Truly in-play matches from Sportmonks `/livescores`
- `GET /api/cricket/results` — Completed matches (`leagueId`, `format` incl. `IPL`, `team`, `q`, `limit`)
- `GET /api/cricket/upcoming` — Scheduled matches in IST (`leagueId`, `format` incl. `IPL`, `window`, `limit`)
- `GET /api/cricket/matches/:id` — Full scorecard (batting, bowling, extras, FoW, confirmed Playing XI, compact commentary)
- `GET /api/cricket/series` — Active leagues/series
- `GET /api/cricket/series/:seasonId/standings` — Points table
- `GET /api/cricket/teams` — Men's international & league teams
- `GET /api/cricket/teams/:teamId/squad?seasonId=` — Squad (auto-falls back to real country women's player records for ranked women's teams)
- `GET /api/cricket/players/:playerId` — Player bio & multi-format career statistics
- `GET /api/cricket/rankings` — Official ICC team rankings (men & women)
- `GET /api/cricket/player-rankings?teamId=&seasonId=&format=&gender=` — Transparent career-stats performance rankings for men and women (deduplicating `Test`/`Test/5day` rows per season)
- `GET /api/cricket/search?q=` — Global search across matches, teams, and series

### Match Interactive & Auth (`/api/*`)
- `GET /api/health` — Server health check
- `POST /api/auth/google`, `POST /api/auth/login`, `POST /api/auth/signup` — Auth endpoints
- `GET /api/matches/:id`, `GET /api/matches/:id/balls?since=` — Live match state & deliveries
- `GET /api/matches/:id/leaderboard?scope=all|cycle` — Fan prediction rankings (`All-Time` or current cycle)
- `POST /api/matches/:id/predictions`, `POST /api/matches/:id/chat`, `POST /api/matches/:id/ask` — Active only while a real match is live (`409 MATCH_NOT_LIVE` otherwise in real-data mode)
- `POST /api/matches/:id/simulate` — Admin-only endpoint (`403` for non-admin)
- `WS /ws?matchId=demo&since=<lastSeq>` — Real-time updates with replay buffer

---

## Known Sportmonks v2.0 Subscription Limitations

- **Active leagues in current plan:** `Twenty20 International` (`T20I`), `Big Bash League` (`BBL`), and `CSA T20 Challenge` (`T20C`).
- **IPL (`league_id = 1`):** Currently restricted by Sportmonks (`404: "This league is not accessible from your subscription."`). Format filtering (`?format=IPL`), Featured Series badges, and UI notices are wired so real IPL data lights up automatically once enabled.
- **Women's cricket:** Sportmonks v2.0 does not expose women's teams under `/teams` or `/teams/:id/squad/:seasonId`. Krikbuzz Live resolves ranked women's teams via `/countries` + `/players?filter[country_id]=...` (`gender === 'f'`) to provide real women's teams, player lists, multi-format rankings, and full player profiles.
- **Player ratings:** Sportmonks v2.0 does not publish official ICC player rating points; player rankings are computed transparently from real career statistics.
