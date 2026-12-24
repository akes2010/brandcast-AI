#!/usr/bin/env bash
# Run BrandCast locally: Postgres + Redis in Docker, API on :4000, web on :3000.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

for cmd in node npm docker curl openssl; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "Missing required command: $cmd"; exit 1; }
done
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required."; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker is not running. Start Docker first."; exit 1; }

# --- 1. Prepare .env -------------------------------------------------------
if [ ! -f .env ]; then
  echo "Creating .env from .env.example"
  cp .env.example .env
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

set_val() {
  local key="$1" value="$2"
  if grep -qE "^[[:space:]]*${key}=" .env; then
    KEY="$key" VALUE="$value" awk '
      BEGIN { k = ENVIRON["KEY"]; v = ENVIRON["VALUE"] }
      $0 ~ "^[[:space:]]*" k "=" { print k "=" v; next }
      { print }
    ' .env > .env.tmp && mv .env.tmp .env
  else
    printf '\n%s=%s\n' "$key" "$value" >> .env
  fi
}

PG_PASS="$(get_val POSTGRES_PASSWORD)"
if [ -z "$PG_PASS" ] || [ "$PG_PASS" = "change_me" ]; then
  PG_PASS="$(openssl rand -hex 16)"
  set_val POSTGRES_PASSWORD "$PG_PASS"
  echo "Set POSTGRES_PASSWORD in .env"
fi

DB_URL="$(get_val DATABASE_URL)"
if [[ "$DB_URL" == *change_me* ]]; then
  set_val DATABASE_URL "${DB_URL//change_me/$PG_PASS}"
fi

MINIO_PASS="$(get_val MINIO_PASSWORD)"
if [ -z "$MINIO_PASS" ] || [ "$MINIO_PASS" = "change_me" ]; then
  set_val MINIO_PASSWORD "$(openssl rand -hex 16)"
  echo "Set MINIO_PASSWORD in .env"
fi

if [ -z "$(get_val SECRETS_ENCRYPTION_KEY)" ]; then
  set_val SECRETS_ENCRYPTION_KEY "$(openssl rand -base64 32)"
  echo "Set SECRETS_ENCRYPTION_KEY in .env"
fi

# Export every key in .env to the child processes.
while IFS= read -r line || [ -n "$line" ]; do
  [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
  k="${BASH_REMATCH[1]}"
  v="${BASH_REMATCH[2]}"
  case "$v" in
    \"*\") v="${v#\"}"; v="${v%\"}" ;;
    \'*\') v="${v#\'}"; v="${v%\'}" ;;
    *) v="${v%%[[:space:]]#*}"; v="${v%"${v##*[![:space:]]}"}" ;;
  esac
  export "$k=$v"
done < .env

API_PORT="${API_PORT:-4000}"
WEB_PORT=3000
export API_URL="${API_URL:-http://localhost:$API_PORT}"

# --- 2. Start Postgres and Redis -------------------------------------------
echo "Starting Postgres and Redis..."
docker compose up -d postgres redis

for i in $(seq 1 30); do
  if docker compose exec -T postgres pg_isready -U brandcast -d brandcast >/dev/null 2>&1; then
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "Postgres did not become ready."
    docker compose logs postgres | tail -n 20
    exit 1
  fi
  sleep 1
done

# --- 3. Install, generate, migrate -----------------------------------------
if [ ! -d node_modules/@nestjs/core ] || [ ! -d node_modules/next ]; then
  echo "Installing npm packages..."
  npm install
fi

echo "Generating Prisma client..."
npm run generate -w packages/db >/dev/null

echo "Applying database migrations..."
npm run deploy -w packages/db

mkdir -p .storage .run
: > .run/api.log
: > .run/web.log

# --- 4. Start API and web ---------------------------------------------------
echo "Starting API and web..."
npm run dev:api > .run/api.log 2>&1 &
API_PID=$!

npm run dev:web > .run/web.log 2>&1 &
WEB_PID=$!

PIDS=("$API_PID" "$WEB_PID")

if [ "${QUEUE_DRIVER:-}" = "bullmq" ]; then
  : > .run/worker.log
  npm run dev:worker > .run/worker.log 2>&1 &
  PIDS+=("$!")
fi

cleanup() {
  trap - EXIT INT TERM
  echo
  echo "Stopping app processes..."
  kill "${PIDS[@]}" 2>/dev/null || true
  wait "${PIDS[@]}" 2>/dev/null || true
  echo "Postgres and Redis are still running. Stop them with: docker compose down"
}
trap cleanup EXIT INT TERM

wait_for() {
  local name="$1" url="$2" pid="$3" log="$4"
  printf 'Waiting for %s' "$name"
  for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null "$url" 2>/dev/null; then
      echo " ready"
      return 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      echo
      echo "$name exited during startup. Last log lines:"
      tail -n 40 "$log"
      exit 1
    fi
    printf '.'
    sleep 1
  done
  echo
  echo "$name did not respond at $url. Last log lines:"
  tail -n 40 "$log"
  exit 1
}

wait_for "API" "http://localhost:$API_PORT/v1/health" "$API_PID" .run/api.log
wait_for "web" "http://localhost:$WEB_PORT/login" "$WEB_PID" .run/web.log

echo
echo "BrandCast is running:"
echo "  Web UI:   http://localhost:$WEB_PORT"
echo "  API docs: http://localhost:$API_PORT/docs"
echo "  Health:   http://localhost:$API_PORT/v1/health"
echo "  Logs:     .run/api.log and .run/web.log"
echo "Without SMTP_HOST, verify and reset links print in .run/api.log."
echo "Press Ctrl+C to stop the API and web."

wait -n "${PIDS[@]}" || true
echo
echo "A process exited. Last log lines:"
for pair in "api:${API_PID}" "web:${WEB_PID}"; do
  name="${pair%%:*}"
  pid="${pair##*:}"
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "--- .run/${name}.log ---"
    tail -n 30 ".run/${name}.log"
  fi
done
exit 1
