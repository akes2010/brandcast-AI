# Deploy BrandCast on a VPS or cloud server

Run the whole system with Docker Compose on one Linux server.
Caddy serves HTTPS and gets a free certificate for your domain.

## What you need

- A Linux server (Ubuntu 22.04 or newer is fine). Use 2 vCPU, 4 GB RAM,
  and 30 GB disk or more. Video rendering with FFmpeg needs CPU and disk.
- A domain name with an A record that points to the server IP address.
- Ports 80 and 443 open in the firewall or cloud security group.

## 1. Install Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"
```

Log out and log in again so the group change applies.
Check that `docker compose version` works.

## 2. Get the code

```bash
git clone https://github.com/akes2010/brandcast-AI.git /opt/brandcast
cd /opt/brandcast
```

## 3. Fill `.env`

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

Set these values:

| Key | Value |
| --- | --- |
| `DOMAIN` | Your domain, for example `app.example.com` |
| `APP_URL` | Your public HTTPS URL, for example `https://app.example.com` |
| `POSTGRES_PASSWORD` | A random password: `openssl rand -hex 16` |
| `MINIO_PASSWORD` | A random password: `openssl rand -hex 16` |
| `SECRETS_ENCRYPTION_KEY` | A 32 byte base64 key: `openssl rand -base64 32` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Your email server. Users need email to verify accounts. |

Keep `ALLOW_MOCK_PROVIDER=false`.
Do not change `SECRETS_ENCRYPTION_KEY` after you add provider or social
credentials. Saved secrets cannot be read with a different key.

Optional values: `PAYSTACK_SECRET_KEY`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `SOCIAL_REDIRECT_URI`. For the AI writer, add any one
key: `LLM_API_KEY` (vendor detected from the key prefix), or a vendor key
(`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`,
`OPENROUTER_API_KEY`). Optional overrides: `LLM_MODEL`, `LLM_BASE_URL`,
`LLM_PROVIDER`. You can also save and test the key in the admin page
**AI setup** after deploy.
The Google redirect URI is `APP_URL/dashboard/social` by default.

The production compose file sets the internal `DATABASE_URL` and `REDIS_URL`
for the containers. You do not need to change the local values in `.env`.

## 4. Deploy

```bash
./deploy.sh
```

The script checks `.env`, builds the API, worker, and web images, starts
Postgres, Redis, the worker, and Caddy, and waits for the API health check.
The API container applies database migrations on startup.

Manual command (same result):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

## 5. Check

```bash
curl https://app.example.com/api/v1/health
```

You should see `{"status":"ok","db":"up",...}`. Then open
`https://app.example.com` in a browser.

Sign up, verify your email, then make your account a super admin:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  exec -e ADMIN_EMAIL=you@example.com api node packages/db/promote-admin.js
```

Add providers and models in the admin pages. To use real generation, add a
provider with the `generic-http` adapter and its credentials. See
`PROVIDER_INTEGRATION_GUIDE.md`.

## Operations

Show status and logs:

```bash
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"
$COMPOSE ps
$COMPOSE logs -f api worker web caddy
```

Update to a new version:

```bash
git pull
./deploy.sh
```

Back up the database and uploaded files:

```bash
$COMPOSE exec -T postgres pg_dump -U brandcast brandcast | gzip > "backup-$(date +%F).sql.gz"
$COMPOSE cp api:/data/storage "./storage-backup-$(date +%F)"
```

Restore:

```bash
gunzip -c backup-YYYY-MM-DD.sql.gz | $COMPOSE exec -T postgres psql -U brandcast brandcast
$COMPOSE cp ./storage-backup-YYYY-MM-DD/. api:/data/storage
```

Copy backups to another machine or a storage service. A backup on the same
server is lost if the disk fails.

## Cloud notes

- Any cloud VM works with the same steps: AWS EC2, Google Compute Engine,
  DigitalOcean Droplet, Hetzner Cloud, and others. Open ports 80 and 443 in
  the cloud firewall or security group.
- The server keeps Postgres, Redis, the database volume, and the uploads
  volume on local disk. Use one server with this setup.
- For a managed Postgres or Redis, edit the `DATABASE_URL` and `REDIS_URL`
  lines under `x-api-env` in `docker-compose.prod.yml`. Then start only the
  services you need, for example:
  `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build api worker web caddy`.
  In that case, add `depends_on` removal for postgres and redis or keep
  placeholders out of the command; `deploy.sh` starts all services.
- File storage uses a local volume. To run more than one API server, add an
  S3-compatible storage adapter first. It is not built yet.

## Security notes

- Only Caddy publishes ports 80 and 443. Postgres and Redis have no host
  ports in production.
- Keep `.env` private (`chmod 600 .env`). It is in `.gitignore`.
- Use a long random `POSTGRES_PASSWORD` and do not reuse it.
- Set `ALLOW_MOCK_PROVIDER=false` so the demo provider is off.
- Set `SMTP_HOST`. Without it, verify and reset links go to the container log.
