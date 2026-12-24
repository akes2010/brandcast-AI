#!/usr/bin/env bash
# Deploy or update BrandCast on a VPS or cloud VM.
# Usage: ./deploy.sh   (see DEPLOY.md for setup steps)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

for cmd in docker curl openssl; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "Missing required command: $cmd"; exit 1; }
done
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required."; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker is not running. Start Docker first."; exit 1; }

COMPOSE=(docker compose -f docker-compose.yml -f docker-compose.prod.yml)

if [ ! -f .env ]; then
  echo "Missing .env. Copy .env.example to .env, fill the values, then run this script again."
  exit 1
fi

get_val() {
  local key="$1" line val
  line="$(grep -E "^[[:space:]]*${key}=" .env | tail -n 1 || true)"
  val="${line#*=}"
  case "$val" in
    \"*\") val="${val#\"}"; val="${val%\"}" ;;
    \'*\') val="${val#\'}"; val="${val%\'}" ;;
    *) val="${val%%[[:space:]]#*}"; val="${val%"${val##*[![:space:]]}"}" ;;
  esac
  printf '%s' "$val"
}

DOMAIN="$(get_val DOMAIN)"
APP_URL="$(get_val APP_URL)"
PG_PASS="$(get_val POSTGRES_PASSWORD)"
MINIO_PASS="$(get_val MINIO_PASSWORD)"
KEY="$(get_val SECRETS_ENCRYPTION_KEY)"
SMTP_HOST="$(get_val SMTP_HOST)"

problems=()
[ -n "$DOMAIN" ] && [ "$DOMAIN" != "localhost" ] && [ "$DOMAIN" != "change_me" ] \
  || problems+=("DOMAIN: set your public domain, for example app.example.com")
[[ "$APP_URL" == https://* ]] \
  || problems+=("APP_URL: set your public HTTPS URL, for example https://app.example.com")
[ -n "$PG_PASS" ] && [ "$PG_PASS" != "change_me" ] \
  || problems+=("POSTGRES_PASSWORD: generate one with openssl rand -hex 16")
[ -n "$MINIO_PASS" ] && [ "$MINIO_PASS" != "change_me" ] \
  || problems+=("MINIO_PASSWORD: generate one with openssl rand -hex 16")
KEY_BYTES="$(printf '%s' "$KEY" | base64 -d 2>/dev/null | wc -c || true)"
[ "$KEY_BYTES" = "32" ] \
  || problems+=("SECRETS_ENCRYPTION_KEY: generate one with openssl rand -base64 32")

if [ "${#problems[@]}" -gt 0 ]; then
  echo "Fix these values in .env before deploying:"
  for p in "${problems[@]}"; do echo "  - $p"; done
  exit 1
fi

if [ -z "$SMTP_HOST" ]; then
  echo "Warning: SMTP_HOST is empty. Verification and reset emails will only print in the API log."
fi

chmod 600 .env

echo "Building and starting the production stack..."
"${COMPOSE[@]}" up -d --build

printf 'Waiting for the API'
ready=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T api node -e \
    "fetch('http://127.0.0.1:4000/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    ready=1
    break
  fi
  printf '.'
  sleep 2
done
echo

if [ "$ready" != "1" ]; then
  echo "API did not become healthy. Last log lines:"
  "${COMPOSE[@]}" logs --tail 40 api
  exit 1
fi

echo
echo "BrandCast is running at: $APP_URL"
echo "Health check: $APP_URL/api/v1/health"
echo "Show logs:    docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f"
echo
echo "To create the first super admin: sign up in the web app, then run:"
echo "  docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -e ADMIN_EMAIL=you@example.com api node packages/db/promote-admin.js"
