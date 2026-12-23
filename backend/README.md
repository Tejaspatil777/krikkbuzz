# Krikbuzz Live backend

This Fastify service implements the API and WebSocket contract in `backend/src/contract.ts`. It uses PostgreSQL for users, match state, deliveries, predictions, and chat. On startup it applies the idempotent SQL schema in `src/db/schema.sql`, restores the latest 20,000 balls, and starts a deterministic demo simulator when the database is ready. The simulator emits a delivery every 2.5 seconds.

## Run locally

1. Start PostgreSQL from the repository root with `docker compose up -d db`.
2. Copy `.env.example` to `.env` and set a private `JWT_SECRET` and `ADMIN_PASSWORD` (at least 12 characters). Keep `.env` out of git.
3. From `backend/`, run `npm ci`, `npm run seed:admin`, then `npm run dev`.
4. `GET http://localhost:4000/api/health` should return `{"status":"ok"}`. The health route does not call PostgreSQL.

The first server start also creates the schema and the `demo` match. The admin seed command creates or promotes the account named by `ADMIN_EMAIL`. Public signup always creates a fan account and discards extra role fields.

## Commands

- `npm test` runs the backend Vitest suite.
- `npm run typecheck` checks strict TypeScript types.
- `npm run seed:admin` creates the admin account from environment variables.
- `npm run start` starts the API and WebSocket server on `PORT` (default 4000).

## API

Public routes: `GET /api/health`, `GET /api/matches`, `GET /api/matches/:id`, `GET /api/matches/:id/balls?since=N`, and `GET /api/matches/:id/leaderboard`.

Bearer token required: `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/matches/:id/predictions`, `POST /api/matches/:id/chat`, `POST /api/matches/:id/ask`, and admin-only `POST /api/matches/:id/simulate`.

WebSocket: `/ws?matchId=demo&since=N`. Only server-to-client messages are accepted. Since the web app imports the shared DTO types from `backend/src/contract.ts`, API response names and shapes stay aligned with the frontend without editing frontend source.

## Data and AI

The demo match uses invented teams and player names. Scores, commentary, and match facts come from the simulator, so this mode needs no cricket provider, API key, or paid data. Real match feeds are out of scope in the plan; do not scrape Cricbuzz or copy its commentary. Sportmonks documents an immediately available free cricket plan with selected competitions (its docs list T20 International, CSA T20 Challenge, and Big Bash) and paid plan trials; confirm league coverage and redistribution rights before selecting it. Its broader ball-by-ball plans are paid. See [Sportmonks free plan coverage](https://docs.sportmonks.com/v2/cricket-api/getting-started/getting-started) and [current cricket pricing](https://www.sportmonks.com/cricket-api/plans-pricing/).

For optional AI, the Gemini Developer API has a no-cost tier in eligible projects, and Groq publishes per-model free-plan rate limits. Quotas and model availability vary by account and change over time; inspect your console limits before enabling traffic. Keep the keys server-side. See [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing) and [Groq rate limits](https://console.groq.com/docs/rate-limits).

Commentary currently uses a deterministic template fallback. Ask derives supported answers from the stored demo balls and refuses unsupported topics. Optional Gemini/Groq variables are kept server-side; an API key alone does not enable an integration. If adding an LLM later, keep it out of the scoring path: use it only for moderation or constrained intent selection, cache commentary facts, and retain the template/refusal fallback.

## Current limits

- One process and one `demo` match; no Redis or multi-instance coordination.
- The match is intentionally fictional. There is no licensed real-time cricket source configured.
- Commentary is template generated. Chat moderation uses a small local blocklist; it is not a complete abuse classifier.
- Ask supports a fixed set of grounded questions, not general cricket knowledge.
- Local Docker/PostgreSQL is required for API features beyond `/api/health`. Docker is not installed in every development environment.
