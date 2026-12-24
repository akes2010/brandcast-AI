# Provider integration guide (Phase 4)

## How routing works
1. Admin adds a provider (HTTPS base URL, key stored AES-256-GCM encrypted, shown only as a mask).
2. Admin adds models with capability, modes, documented languages, max seconds per job, aspect ratios, reference-image support, pricing unit, and price in micro-USD (1 USD = 1,000,000).
3. A model is ignored for customer routing until an admin clicks "I verified this price". Editing a price clears the verification.
4. Tiers (ECONOMY / STANDARD / PREMIUM) set a minimum quality score and an optional per-job cost cap. Set them via `PUT /v1/admin/tiers/:key`.
5. Pricing config (`PUT /v1/admin/pricing`): target margin in basis points (4000 = 40%), overhead, minimum price. Customers get no estimates until it is set.
6. `POST /v1/estimates` returns the chosen engine, alternatives with prices, and limitations. Nothing is upgraded silently.

## Rules
- Enter only what the provider documents. Empty language list = unknown, so language-specific requests exclude that model.
- The reachability check proves the host answers. It does NOT prove the key, model or capability works. Phase 5 adds a real test job.
- Adapters implement `ProviderAdapter` in `apps/api/src/providers/adapter.ts`. No vendor adapter exists yet.

## Bootstrapping an admin
Register normally, then: `ADMIN_EMAIL=you@example.com npm run admin:promote`.

## Provider HTTP contract (`adapterKey: "generic-http"`)

The built-in HTTP adapter calls your provider or gateway at the configured `baseUrl`. Credentials are decrypted in memory for each call and sent according to `authMethod`:

- `BEARER`: `Authorization: Bearer <credential>`
- `API_KEY_HEADER`: header named `authHeaderName` (default `X-API-Key`)
- `BASIC`: `Authorization: Basic base64(credential)` with credential written as `username:password`
- `NONE`: no auth header

Endpoints:

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| POST | `/jobs` | JSON job request: `capability`, `mode`, `model`, `durationSec?`, `aspectRatio?`, `language?`, `text?`, `prompt?` | `{ "id": "<provider job id>" }` |
| GET | `/jobs/{id}` | - | `{ "state": "QUEUED" \| "RUNNING" \| "SUCCEEDED" \| "FAILED" \| "CANCELLED", "progress"?: 0-100, "error"?: string \| { "code", "message", "retryable" } }` |
| POST | `/jobs/{id}/cancel` | - | 2xx |
| GET | `/jobs/{id}/output` | - | media bytes with a `Content-Type` such as `video/mp4` or `audio/mpeg` |
| GET | `/usage/{id}` | - | `{ "units": number, "unit": string }` (optional) |
| GET | `/health` | - | 2xx when healthy |

The runner polls `/jobs/{id}` until a terminal state. Non-retryable failures from the provider (`error.retryable: false`, or HTTP 4xx) fail the job at once. Retryable failures retry up to `maxAttempts`. Output files are stored under `<orgId>/jobs/` and registered as media assets.
