# Changelog
## Phase 8 (unreleased)
- Social module: platform capability matrix, OAuth connect (PKCE, single-use state), encrypted tokens, YouTube adapter, scheduling and retries, manual packages, AI-disclosure caption line, social page and share form.
## Phase 7 (unreleased)
- Atomic credit ledger (reserve/settle/release/refund/adjust) with idempotency and DB constraints; Paystack checkout, server-side verification and signed webhook; credit packs; settlement after jobs; 402 on insufficient credits; billing page; admin adjustments.
## Phase 6 (unreleased)
- Render presets, SRT captions, heuristic clip proposals, safe FFmpeg runner with ffprobe validation, thumbnails, org-scoped downloads, clips and exports page. Real FFmpeg integration tests.
## Phase 5 (unreleased)
- Presenter profiles with consent rule; scene planner; job state machine; idempotent runner with retries and cancel; in-process and BullMQ queues; mock adapter (demo); estimate and submit endpoints with price confirmation; production and presenters pages.
## Phase 4 (unreleased)
- Provider registry with encrypted credentials (masked), models/capabilities/pricing, admin audit trail, super-admin guard, reachability check.
- Production tiers, pricing config, routing engine (no silent upgrades, price-verification gate), customer estimate endpoint.
- Admin providers page; `admin:promote` CLI.
## Phase 3 (unreleased)
- LLM adapter (Anthropic implementation untested live; mock for tests), script generation with speaker roster, 10 formats, tone controls, language list with review notes.
- Script versions, per-line edit, single-line regeneration, approval bound to the latest version (edits void approval).
- Quality checks: unknown speakers, numbers not in approved facts, length mismatch.
- Fact extraction proposes facts for human approval. Projects and script studio pages.
## Phase 2 (unreleased)
- Brands, products, knowledge documents (paste / URL / upload), facts with approve-reject workflow, brief readiness check, projects.
- SSRF-safe page fetcher, upload allow-list with magic-byte checks, path-safe local storage adapter.
- Brands UI (list, create, detail with fact review).
## Phase 1b
- Mailer adapter, password reset, org listing, web shell, Docker/Caddy/CI skeleton.
## Phase 1a
- Auth, tenancy policy, secret encryption, health check.
