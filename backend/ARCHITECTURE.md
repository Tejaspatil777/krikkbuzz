# Backend architecture

The service has one Fastify process, PostgreSQL persistence, and a `ws` endpoint attached to Fastify's HTTP server. `contract.ts` is the shared HTTP/WebSocket DTO contract consumed by the frontend as types only.

```text
HTTP /api/* ── Fastify routes ── PostgreSQL
WebSocket /ws ── replay hub ─────┘
                       ▲
2.5s simulator ─ scoring + persist ─ publish ball/commentary
```

## Delivery lifecycle

At each delivery the simulator locks the current over row, determines an outcome from a repeatable `(cycle, seq)` seed, persists the ball and updated score, then broadcasts the ball. The hub retains the most recent 20,000 balls and replays newer sequence numbers on reconnect. Startup restores that retained window and the match totals from PostgreSQL. The public health route does not depend on the database.

Overs count legal deliveries only; wides and no-balls add one extra and do not increment the legal-ball count. Byes and leg-byes count as team extras. When an over or innings closes, picks are scored with 10 / 3 / 0 points and leaderboard updates are broadcast.

## Prediction concurrency

Prediction creation starts a PostgreSQL transaction, creates an `OPEN` over row if needed, takes a shared row lock, and inserts the fan's pick under a unique constraint. The simulator changes the same row to `LOCKED` before the first delivery. Thus a pending prediction transaction completes before the lock, or observes `LOCKED` and fails; duplicate fan/over picks fail at the database constraint.

## Authentication and chat

Passwords are Argon2id hashes. JWTs expire in seven days. Each authenticated request loads the account role from PostgreSQL, and the admin-only simulation route checks that database role. Signup never accepts a role assignment. Login failures are limited by IP and normalized email. Chat is plain text, limited to five messages per user per ten seconds, checked against a local blocklist, then persisted and broadcast. There is no model moderation adapter yet, so the blocklist is a limited fallback and can miss abusive content.

## AI boundaries and scale

Commentary is generated from one delivery's facts with fixed templates. Ask answers a small set of match-data questions from retained deliveries and refuses unsupported topics. No model output supplies score values. Optional model API keys are not currently called. If adding an LLM, keep it off the simulator's critical path, cache fact-derived commentary, constrain Ask to validated intent/player values, and fall back to these templates. A 1.5 second moderation timeout should fall back to the local blocklist (fail-open beyond it); state that trade-off before enabling such an adapter.

The WebSocket hub is process-local. Multiple instances need shared pub/sub and leader election before scaling. The project plan's retained feed target is 20,000 rows; a pruning worker and multi-instance Redis path remain future work.
