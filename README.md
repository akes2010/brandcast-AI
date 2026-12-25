# BrandCast AI Studio

AI-hosted video podcasts and social clips: brands and approved facts, script
studio, production jobs, rendering and clips, credits and payments, and social
publishing.

## Local run
Requirements: Node.js 20+, Docker with Compose v2, curl, openssl.

1. `./run-local.sh` (or `npm run local`)

What the script does:
- Creates `.env` from `.env.example` and fills `POSTGRES_PASSWORD`,
  `MINIO_PASSWORD`, `SECRETS_ENCRYPTION_KEY`, and `DATABASE_URL`.
- Starts Postgres and Redis in Docker, waits for Postgres, runs `npm install`
  if needed, generates the Prisma client, and applies migrations.
- Starts the API on http://localhost:4000/docs and the web app on
  http://localhost:3000, and waits until both answer.
- Stops API and web on Ctrl+C. Stop the containers with `docker compose down`.

Without `SMTP_HOST`, verify and reset links print in `.run/api.log`.
Use `ADMIN_EMAIL=you@example.com npm run admin:promote` after sign-up to make
that user a super admin.

Manual steps: `cp .env.example .env`, fill values, `docker compose up -d`,
`npm install && npm run generate -w packages/db`, `npm run db:migrate`,
then `npm run dev:api` and `npm run dev:web` in two terminals. `npm test` runs
the API tests.

## AI writer setup
The script writer and fact extractor work with any AI vendor. Add one key:
- In the admin page **AI setup** (`/admin/ai`). The key is stored encrypted and can be tested with one click.
- Or in `.env`: `LLM_API_KEY` (vendor detected from the key prefix) or a vendor key such as `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENROUTER_API_KEY`. Set `LLM_MODEL`, `LLM_BASE_URL`, or `LLM_PROVIDER` to override the default model or endpoint.

A key saved in **AI setup** takes priority over `.env`. Supported formats: OpenAI and OpenAI-compatible gateways (Groq, OpenRouter, Ollama), Anthropic Messages API, and Google Gemini.

## Provider integration
Admin adds a provider, credential and models under `/admin/providers`. The
built-in `generic-http` adapter runs jobs against any provider or gateway that
implements the HTTP contract in `PROVIDER_INTEGRATION_GUIDE.md`. The demo
`mock` adapter only runs when `ALLOW_MOCK_PROVIDER=true`.

## Deploy to a VPS or cloud server
See `DEPLOY.md` for the full guide. In short:

1. Point your domain at the server and open ports 80 and 443.
2. Copy `.env.example` to `.env`. Set `DOMAIN`, `APP_URL` (HTTPS), random
   `POSTGRES_PASSWORD` and `MINIO_PASSWORD`, a 32 byte base64
   `SECRETS_ENCRYPTION_KEY` (`openssl rand -base64 32`), and SMTP values.
3. Run `./deploy.sh`.

The script checks `.env` and starts the production stack with
`docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`:
API, worker, web, Postgres, Redis, and Caddy for automatic HTTPS. The API
container applies database migrations on startup. The worker runs background
jobs on BullMQ (Redis). Uploaded files are kept in a persistent Docker volume.

The app checks required production settings at startup and stops with a clear
message if one is missing or invalid.

To make the first super admin after sign-up:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  exec -e ADMIN_EMAIL=you@example.com api node packages/db/promote-admin.js
```

## Status
- API and web typechecks, the web production build, and both Docker images
  build.
- 160 tests pass (12 PostgreSQL ledger tests run only when `PG_TEST_URL` is set).
- The production Docker stack was tested locally with HTTPS through Caddy:
  migrations applied to a fresh Postgres 16 volume, API health returned
  `{"status":"ok","db":"up"}`, the API worker connected to Redis/BullMQ, and
  the web app served pages through Caddy.
- Not verified live here (no credentials or external services in this
  environment): live Paystack, live Google/YouTube OAuth and upload, live LLM,
  and a live `generic-http` provider. Each has an adapter and tests against
  local fakes.
- Not built: agency/white-label phase, provider vendor-specific adapters,
  Facebook/Instagram/TikTok/LinkedIn direct adapters, S3 storage adapter.
