# Billing and credits (Phase 7)

## Money flow
Pack purchase: `POST /v1/billing/checkout {packId}` (org ADMIN+) -> server creates a PENDING payment from the pack row (amount, currency and credits never come from the client) -> Paystack checkout -> customer returns to `/dashboard/billing?reference=...` -> `GET /v1/billing/verify` and/or the signed webhook call `PaymentsService.fulfil`, which **re-verifies with Paystack's API**, checks amount and currency match, then grants credits with idempotency key `payment:<reference>`.

## Credit accounting
- `CreditsService` is the only writer of `CreditWallet`, `CreditLedger`, `CreditReservation`, using raw SQL: one transaction per change = conditional `UPDATE ... WHERE available + delta >= 0` plus an append-only ledger row with a UNIQUE idempotency key.
- Job batches: **reserve** on submit (402 if short) -> **settle** actual (completed scenes only) and release the rest when all jobs are finished; cancelled and failed scenes are not charged. `refundSettled` reverses a settled reservation once.
- Database constraints (apply `packages/db/sql/credits_constraints.sql` to the migration that creates the tables): no negative balances, valid reservation states, ledger rows cannot be updated or deleted.
- Admin: credit packs CRUD, manual adjustment with mandatory reason (ledger + audit log), `creditValueMicroUsd` in pricing config.

## Setup order
1. `PUT /v1/admin/pricing` with `creditValueMicroUsd` (e.g. value of one credit), margin, overhead, minimum price.
2. `POST /v1/admin/packs` to create packs (price in kobo for NGN).
3. Set `PAYSTACK_SECRET_KEY`; in the Paystack dashboard set the webhook URL to `https://<your-domain>/api/v1/webhooks/paystack`.

## Not built
Flutterwave adapter, subscriptions and plans, annual billing, white-label plans, payment refunds through the gateway, receipts/invoices, exchange rates and multi-currency conversion (packs carry one fixed currency each), email notifications, per-provider spend caps, payment reconciliation job.
