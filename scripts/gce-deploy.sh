#!/usr/bin/env bash
# One-command setup & deploy script for Krikbuzz Live on a GCP Compute Engine Ubuntu VM.
# Runs PostgreSQL 17 on the VM disk + single-container app + Caddy HTTPS.
set -euo pipefail

echo "=== Krikbuzz Live — GCP Compute Engine Docker Setup ==="

# 1. Install Docker + Compose plugin if missing
if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  sudo apt-get update -y
  sudo apt-get install -y docker.io docker-compose-plugin
  sudo systemctl enable --now docker
  sudo usermod -aG docker "$USER" || true
fi

# 2. Ensure persistent Postgres data directory exists on disk
PGDATA_PATH="${PGDATA_DIR:-./data/postgres}"
mkdir -p "$PGDATA_PATH"

# 3. Create .env from .env.example with random secrets if not present
if [ ! -f .env ]; then
  cp .env.example .env
  RAND_PG="$(openssl rand -hex 20)"
  RAND_JWT="$(openssl rand -hex 32)"
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=${RAND_PG}/" .env
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=${RAND_JWT}/" .env
  echo ""
  echo "Created .env with auto-generated POSTGRES_PASSWORD and JWT_SECRET."
  echo "Please edit .env and fill in: DOMAIN, CORS_ORIGIN, SPORTMONKS_API_KEY, GOOGLE_CLIENT_ID"
  echo "Then re-run: bash scripts/gce-deploy.sh"
  exit 0
fi

# 4. Validate required keys are not placeholders
for key in POSTGRES_PASSWORD JWT_SECRET SPORTMONKS_API_KEY GOOGLE_CLIENT_ID DOMAIN; do
  val="$(grep -E "^${key}=" .env | head -n1 | cut -d= -f2- || true)"
  if [ -z "$val" ] || [[ "$val" == replace-with-* ]] || [[ "$val" == "your-domain.com" ]]; then
    echo "ERROR: Please set a real value for ${key} in .env before deploying."
    exit 1
  fi
done

# 5. Build and start all containers
echo "Building and starting containers (db + app + caddy)..."
docker compose up -d --build

echo ""
echo "Waiting for health check..."
sleep 6
docker compose ps
echo ""
echo "Done! Check logs anytime with: docker compose logs -f app"
echo "Backup Postgres anytime with: docker compose exec -T db pg_dump -U krikbuzz krikbuzz > backup.sql"
