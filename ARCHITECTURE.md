# Krikbuzz Live — Architecture

## Overview
Krikbuzz Live is a **single-node modular monolith** deployed behind Caddy HTTPS on one public origin:
- Fastify serves the static Next.js export (`frontend/out`), `/api/*`, and `/ws`.
- **Hybrid live data:** when a real Sportmonks match is live, it streams that live match; otherwise the **always-live `demo` simulator** keeps deliveries, commentary, predictions, leaderboard, chat, and AI Ask running 24×7.
- Real schedule, results, series, teams, players, and rankings remain available via Sportmonks routes (`/api/cricket/*`).

## Life of one ball
1. Delivery comes from the live Sportmonks feed (if active) or the deterministic `demo` simulator (every 2.5 s).
2. Over row is locked (`status = 'LOCKED'`) before saving the first delivery.
3. Ball row is persisted inside a PostgreSQL transaction (`PRIMARY KEY (match_id, seq)`) **before** publishing to WebSocket clients.
4. Predictions are scored idempotently when an over ends (or innings finishes early), and the leaderboard is broadcast.
5. Innings summaries (3 SQL highlights) are generated and persisted in `summaries` (`FR-G2`).
6. AI commentary runs asynchronously via `llm/` (`gemini-3.8-flash` → `openai/gpt-oss-20b` → varied templates), cached by `facts_hash` in `commentary_cache` and checked by the hallucination guard.

## Gap-free replay & locking
- The WebSocket hub retains up to 20,000 balls in memory and replays missed deliveries synchronously before adding the socket to the room.
- Predictions acquire `SELECT ... FOR SHARE` on the `overs` row inside a transaction and enforce a unique constraint per user per over.

## AI guardrails & trade-offs
- **Ask:** LLM selects only `{intent, player}` from fixed enums/squads (with keyword fallback); code runs parameterized queries and formats the answer.
- **Commentary:** checked so numbers/player names match that ball's facts (honest limit: cannot catch every subtle phrasing issue).
- **Moderation:** local blocklist + 1.5 s LLM moderation (`422`); LLM timeout fails open apart from the local blocklist.

## What breaks first at 100,000 fans?
The single Node.js process (event loop, memory, outbound bandwidth ~50 MB/ball = ~20 MB/s at 2.5 s) and reconnect storm on restart. Scale path: multiple hub instances with Redis pub/sub, shared replay buffers, jittered client backoff, and edge fan-out.
