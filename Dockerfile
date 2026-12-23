# Krikbuzz Live — Production single-container build (GCP Compute Engine / Docker Compose)
# Serves Next.js static export (/app/frontend/out) + Fastify API + WebSocket (/ws)

# ---- Stage 1: Build Next.js static export ----
FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /app

# Frontend imports TypeScript types ONLY from ../backend/src/contract.ts
COPY backend/src/contract.ts ./backend/src/contract.ts

COPY frontend/package.json frontend/package-lock.json ./frontend/
WORKDIR /app/frontend
RUN npm ci

COPY frontend/ ./

# In same-origin Cloud Run deployment, keep NEXT_PUBLIC_API_URL empty.
# Pass NEXT_PUBLIC_GOOGLE_CLIENT_ID as a build arg (public OAuth Web Client ID, NOT a secret).
ARG NEXT_PUBLIC_API_URL=""
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID

RUN npm run build

# ---- Stage 2: Production runtime (Fastify + WebSocket + static frontend) ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app/backend

ENV NODE_ENV=production
ENV PORT=8080

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/src ./src
COPY backend/tsconfig.json ./tsconfig.json
COPY --from=frontend-builder /app/frontend/out /app/frontend/out

# Run as non-root user provided by the official Node image
RUN chown -R node:node /app
USER node

EXPOSE 8080

CMD ["node", "--import", "tsx", "src/server.ts"]
