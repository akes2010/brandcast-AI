import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import { createHmac } from 'crypto';
import { Pool } from 'pg';
const db: any = vi.hoisted(() => ({ creditPack: {}, paymentTransaction: {}, auditLog: {}, generationJob: {}, script: {}, scriptVersion: {}, productionTier: {}, pricingConfig: {}, providerModel: {} }));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { CreditsService, InsufficientCredits, Store, Tx } from '../src/credits/credits.service';
import { SettlementService } from '../src/credits/settlement.service';
import { PaymentsService } from '../src/payments/payments.service';
import { PaystackGateway } from '../src/payments/gateway';
import { JobsService } from '../src/production/jobs.service';

const PG = process.env.PG_TEST_URL;
class PgStore implements Store {
  constructor(private pool: Pool) {}
  async query(sql: string, p: any[] = []) { return (await this.pool.query(sql, p)).rows; }
  async transaction<T>(fn: (tx: Tx) => Promise<T>) {
    const c = await this.pool.connect();
    try { await c.query('BEGIN'); const r = await fn({ query: async (s, p = []) => (await c.query(s, p)).rows, exec: async (s, p = []) => { await c.query(s, p); } }); await c.query('COMMIT'); return r; }
    catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
}
const DDL = `
DROP TABLE IF EXISTS "CreditLedger","CreditReservation","CreditWallet" CASCADE;
CREATE TABLE "CreditWallet"("orgId" TEXT PRIMARY KEY, available INTEGER NOT NULL DEFAULT 0, reserved INTEGER NOT NULL DEFAULT 0, "updatedAt" TIMESTAMP(3) NOT NULL);
CREATE TABLE "CreditLedger"(id TEXT PRIMARY KEY, "orgId" TEXT NOT NULL, type TEXT NOT NULL, "availableDelta" INTEGER NOT NULL, "reservedDelta" INTEGER NOT NULL, "availableAfter" INTEGER NOT NULL, "reservedAfter" INTEGER NOT NULL,
  "referenceType" TEXT, "referenceId" TEXT, "idempotencyKey" TEXT NOT NULL, reason TEXT, "createdBy" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX "CreditLedger_idempotencyKey_key" ON "CreditLedger"("idempotencyKey");
CREATE TABLE "CreditReservation"(id TEXT PRIMARY KEY, "orgId" TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, "settledAmount" INTEGER NOT NULL DEFAULT 0, ref TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL);
CREATE UNIQUE INDEX "CreditReservation_ref_key" ON "CreditReservation"(ref);`;

describe.skipIf(!PG)('Credits ledger on REAL PostgreSQL', () => {
  let pool: Pool, svc: CreditsService; const O = 'org-1';
  beforeAll(async () => { pool = new Pool({ connectionString: PG, max: 20 }); await pool.query(DDL); await pool.query(await fs.readFile(path.resolve(__dirname, '../../../packages/db/sql/credits_constraints.sql'), 'utf8')); svc = new CreditsService(new PgStore(pool)); });
  beforeEach(async () => { await pool.query('TRUNCATE "CreditLedger","CreditWallet","CreditReservation"'); });
  afterAll(async () => { await pool.end(); });
  const consistent = async (org = O) => { const w = await svc.wallet(org); const { rows } = await pool.query(`SELECT COALESCE(SUM("availableDelta"),0)::int a, COALESCE(SUM("reservedDelta"),0)::int r FROM "CreditLedger" WHERE "orgId"=$1`, [org]); expect(rows[0]).toEqual({ a: w.available, r: w.reserved }); };

  it('grants once even when the same payment key is applied 20 times in parallel', async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => svc.grant(O, 100, 'PURCHASE', 'payment:ref1')));
    expect(r.filter(x => !x.duplicate)).toHaveLength(1); expect(await svc.wallet(O)).toEqual({ available: 100, reserved: 0 }); await consistent();
  });
  it('cannot overspend: 50 parallel reservations of 10 against 100 credits succeed exactly 10 times', async () => {
    await svc.grant(O, 100, 'GRANT', 'g1');
    const r = await Promise.allSettled(Array.from({ length: 50 }, (_, i) => svc.reserve(O, 10, `job:${i}`)));
    expect(r.filter(x => x.status === 'fulfilled')).toHaveLength(10); expect(r.filter((x: any) => x.status === 'rejected').every((x: any) => x.reason instanceof InsufficientCredits)).toBe(true);
    expect(await svc.wallet(O)).toEqual({ available: 0, reserved: 100 }); await consistent();
  });
  it('reserving with the same reference 20 times in parallel holds credits once', async () => {
    await svc.grant(O, 100, 'GRANT', 'g1'); const r = await Promise.all(Array.from({ length: 20 }, () => svc.reserve(O, 10, 'submit:same')));
    expect(new Set(r.map(x => x.id)).size).toBe(1); expect(await svc.wallet(O)).toEqual({ available: 90, reserved: 10 }); await consistent();
  });
  it('concurrent settle and release of one reservation: exactly one applies', async () => {
    await svc.grant(O, 100, 'GRANT', 'g1'); const { id } = await svc.reserve(O, 10, 'r1');
    const [a, b] = await Promise.all([svc.settle(id, 7), svc.release(id)]); expect([a.changed, b.changed].filter(Boolean)).toHaveLength(1);
    const w = await svc.wallet(O); expect(w.reserved).toBe(0); expect([93, 100]).toContain(w.available); await consistent();
  });
  it('partial settlement returns the unused part; repeated settle does nothing', async () => {
    await svc.grant(O, 100, 'GRANT', 'g1'); const { id } = await svc.reserve(O, 30, 'r2');
    expect((await svc.settle(id, 12)).changed).toBe(true); expect((await svc.settle(id, 12)).changed).toBe(false); expect(await svc.wallet(O)).toEqual({ available: 88, reserved: 0 }); await consistent();
  });
  it('rejects settling more than was reserved', async () => { await svc.grant(O, 100, 'GRANT', 'g1'); const { id } = await svc.reserve(O, 10, 'r3'); expect((await svc.settle(id, 11)).changed).toBe(false); expect(await svc.wallet(O)).toEqual({ available: 90, reserved: 10 }); });
  it('refunds a settled job exactly once under 10 parallel attempts', async () => {
    await svc.grant(O, 100, 'GRANT', 'g1'); const { id } = await svc.reserve(O, 20, 'r4'); await svc.settle(id, 20); expect((await svc.wallet(O)).available).toBe(80);
    const r = await Promise.all(Array.from({ length: 10 }, () => svc.refundSettled(id, 'provider failure'))); expect(r.filter(x => x.changed)).toHaveLength(1); expect(await svc.wallet(O)).toEqual({ available: 100, reserved: 0 }); await consistent();
  });
  it('a released reservation cannot be refunded or settled afterwards', async () => {
    await svc.grant(O, 50, 'GRANT', 'g1'); const { id } = await svc.reserve(O, 10, 'r5'); await svc.release(id);
    expect((await svc.refundSettled(id, 'x')).changed).toBe(false); expect((await svc.settle(id, 5)).changed).toBe(false); expect(await svc.wallet(O)).toEqual({ available: 50, reserved: 0 });
  });
  it('admin adjustment cannot push the balance below zero; a reason is mandatory', async () => {
    await svc.grant(O, 10, 'GRANT', 'g1'); await expect(svc.adjust(O, -11, 'correction needed', 'admin')).rejects.toBeInstanceOf(InsufficientCredits); await expect(svc.adjust(O, 5, 'no', 'admin')).rejects.toThrow('reason');
    await svc.adjust(O, -4, 'refund duplicate promo', 'admin'); expect((await svc.wallet(O)).available).toBe(6); await consistent();
  });
  it('one organisation cannot reuse another organisation\'s reservation reference', async () => {
    await svc.grant(O, 50, 'GRANT', 'g1'); await svc.reserve(O, 10, 'shared-ref'); await svc.grant('org-2', 50, 'GRANT', 'g2'); await expect(svc.reserve('org-2', 10, 'shared-ref')).rejects.toThrow('another organisation');
  });
  it('database itself refuses ledger edits, deletes and negative balances', async () => {
    await svc.grant(O, 10, 'GRANT', 'g1');
    await expect(pool.query(`UPDATE "CreditLedger" SET reason='tamper'`)).rejects.toThrow('append-only'); await expect(pool.query(`DELETE FROM "CreditLedger"`)).rejects.toThrow('append-only');
    await expect(pool.query(`UPDATE "CreditWallet" SET available = -1`)).rejects.toThrow(/credit_wallet_nonneg/);
  });
  it('lists the ledger newest first', async () => { await svc.grant(O, 10, 'GRANT', 'a'); await svc.grant(O, 5, 'GRANT', 'b'); const l = await svc.ledger(O, 10); expect(l).toHaveLength(2); expect(l[0].availableAfter).toBe(15); });
});

describe('PaymentsService (mocked DB, fake gateway)', () => {
  let pay: any, credits: any, gw: any, svc: PaymentsService;
  const pack = { id: 'pk', credits: 500, priceMinor: 500000, currency: 'NGN', active: true };
  beforeEach(() => {
    vi.clearAllMocks(); credits = { grant: vi.fn(async () => ({ duplicate: false })) };
    gw = { name: 'PAYSTACK', initialize: vi.fn(async () => ({ authorizationUrl: 'https://pay.example/x' })), verify: vi.fn(), parseWebhook: vi.fn() };
    pay = { id: 'p1', orgId: 'o', reference: 'ref1', amountMinor: 500000, currency: 'NGN', credits: 500, status: 'PENDING' };
    db.creditPack.findFirst = vi.fn(async () => pack); db.paymentTransaction.create = vi.fn(async (a: any) => a.data); db.auditLog.create = vi.fn();
    db.paymentTransaction.findUnique = vi.fn(async () => pay); db.paymentTransaction.updateMany = vi.fn(async (a: any) => { if (pay.status === a.where.status) { Object.assign(pay, a.data); return { count: 1 }; } return { count: 0 }; });
    svc = new PaymentsService(gw, credits);
  });
  it('charges the pack price from the server, whatever the client says', async () => {
    const r = await svc.checkout('o', 'u', 'a@b.com', 'pk'); expect(db.paymentTransaction.create.mock.calls[0][0].data).toMatchObject({ amountMinor: 500000, credits: 500, orgId: 'o' });
    expect(gw.initialize.mock.calls[0][0]).toMatchObject({ amountMinor: 500000, currency: 'NGN' }); expect(r.authorizationUrl).toContain('https://'); expect(credits.grant).not.toHaveBeenCalled();
  });
  it('unknown pack and unconfigured gateway are refused', async () => {
    db.creditPack.findFirst.mockResolvedValue(null); await expect(svc.checkout('o', 'u', 'a@b.com', 'x')).rejects.toThrow('not found');
    await expect(new PaymentsService(null, credits).checkout('o', 'u', 'a@b.com', 'pk')).rejects.toThrow('not configured');
  });
  it('a pending payment grants nothing (a redirect alone is not proof)', async () => { gw.verify.mockResolvedValue({ status: 'pending', amountMinor: 0, currency: 'NGN' }); expect((await svc.fulfil('ref1')).status).toBe('PENDING'); expect(credits.grant).not.toHaveBeenCalled(); });
  it('a failed payment is marked failed and grants nothing', async () => { gw.verify.mockResolvedValue({ status: 'failed', amountMinor: 0, currency: 'NGN' }); expect((await svc.fulfil('ref1')).status).toBe('FAILED'); expect(pay.status).toBe('FAILED'); expect(credits.grant).not.toHaveBeenCalled(); });
  it('an amount or currency mismatch grants nothing and is audited', async () => {
    gw.verify.mockResolvedValue({ status: 'success', amountMinor: 100, currency: 'NGN' }); expect((await svc.fulfil('ref1')).status).toBe('FAILED'); expect(credits.grant).not.toHaveBeenCalled(); expect(db.auditLog.create.mock.calls[0][0].data.action).toBe('payment.mismatch');
    pay.status = 'PENDING'; gw.verify.mockResolvedValue({ status: 'success', amountMinor: 500000, currency: 'USD' }); expect((await svc.fulfil('ref1')).status).toBe('FAILED'); expect(credits.grant).not.toHaveBeenCalled();
  });
  it('a verified payment grants credits once with a per-reference idempotency key; replays do not grant again', async () => {
    gw.verify.mockResolvedValue({ status: 'success', amountMinor: 500000, currency: 'NGN' }); const r = await svc.fulfil('ref1'); expect(r).toEqual({ status: 'SUCCESS', credits: 500 });
    expect(credits.grant).toHaveBeenCalledWith('o', 500, 'PURCHASE', 'payment:ref1', 'p1', expect.any(String)); await svc.fulfil('ref1'); await svc.fulfil('ref1'); expect(credits.grant).toHaveBeenCalledTimes(1); expect(gw.verify).toHaveBeenCalledTimes(1);
  });
  it('a customer cannot verify another organisation\'s payment', async () => { await expect(svc.fulfil('ref1', 'other-org')).rejects.toThrow('not found'); expect(gw.verify).not.toHaveBeenCalled(); });
  it('webhooks: invalid signature is rejected; valid charge.success re-verifies with the gateway', async () => {
    gw.parseWebhook.mockReturnValue(null); expect(await svc.webhook(Buffer.from('{}'), 'bad')).toBe(false); expect(gw.verify).not.toHaveBeenCalled();
    gw.parseWebhook.mockReturnValue({ event: 'charge.success', reference: 'ref1' }); gw.verify.mockResolvedValue({ status: 'success', amountMinor: 500000, currency: 'NGN' }); expect(await svc.webhook(Buffer.from('{}'), 'ok')).toBe(true); expect(credits.grant).toHaveBeenCalledTimes(1);
  });
});
describe('Paystack webhook signature', () => {
  const g = new PaystackGateway('sk_test_secret'); const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'r1' } }));
  it('accepts a correct HMAC-SHA512 and rejects tampering, wrong key and missing header', () => {
    const sig = createHmac('sha512', 'sk_test_secret').update(body).digest('hex'); expect(g.parseWebhook(body, sig)).toEqual({ event: 'charge.success', reference: 'r1' });
    expect(g.parseWebhook(Buffer.from(body.toString().replace('r1', 'r2')), sig)).toBeNull(); expect(g.parseWebhook(body, createHmac('sha512', 'other').update(body).digest('hex'))).toBeNull(); expect(g.parseWebhook(body, undefined)).toBeNull(); expect(g.parseWebhook(body, 'short')).toBeNull();
  });
});
describe('SettlementService (mocked)', () => {
  let credits: any, s: SettlementService; beforeEach(() => { credits = { settle: vi.fn(async () => ({})), release: vi.fn(async () => ({})) }; s = new SettlementService(credits); });
  const jobs = (...j: any[]) => { db.generationJob.findMany = vi.fn(async () => j); };
  it('waits while any job is still running', async () => { jobs({ state: 'SUCCEEDED', estimatedCredits: 5 }, { state: 'RUNNING', estimatedCredits: 5 }); await s.check('r'); expect(credits.settle).not.toHaveBeenCalled(); expect(credits.release).not.toHaveBeenCalled(); });
  it('charges everything when all succeed', async () => { jobs({ state: 'SUCCEEDED', estimatedCredits: 5 }, { state: 'SUCCEEDED', estimatedCredits: 7 }); await s.check('r'); expect(credits.settle).toHaveBeenCalledWith('r', 12); });
  it('charges only completed scenes on partial completion', async () => { jobs({ state: 'SUCCEEDED', estimatedCredits: 5 }, { state: 'FAILED', estimatedCredits: 7 }, { state: 'CANCELLED', estimatedCredits: 3 }); await s.check('r'); expect(credits.settle).toHaveBeenCalledWith('r', 5); });
  it('releases everything when nothing completed', async () => { jobs({ state: 'FAILED', estimatedCredits: 5 }, { state: 'CANCELLED', estimatedCredits: 7 }); await s.check('r'); expect(credits.release).toHaveBeenCalledWith('r'); expect(credits.settle).not.toHaveBeenCalled(); });
  it('ignores jobs without a reservation', async () => { await s.check(null); await s.check(undefined); expect(credits.settle).not.toHaveBeenCalled(); });
});
describe('JobsService credit enforcement (mocked)', () => {
  const L = (s: string) => ({ speaker: s, text: Array(12).fill('word').join(' ') });
  const cand = (cap: string, mode: string) => ({ modelId: cap, providerId: 'p', providerName: 'Mock', modelKey: cap, capability: cap, modes: [mode], languages: ['en'], maxDurationSec: 20, aspectRatios: ['9:16'], referenceImages: false, audio: false, lipSync: false, pricingUnit: 'PER_SECOND', unitCostMicroUsd: 1000, pricingVerified: true, quality: 5, providerEnabled: true, modelEnabled: true, health: 'UP' });
  let svc: JobsService, credits: any, created: any[];
  beforeEach(() => {
    created = []; credits = { wallet: vi.fn(async () => ({ available: 0, reserved: 0 })), reserve: vi.fn(async () => { throw new InsufficientCredits(); }), release: vi.fn(async () => ({})) };
    svc = new JobsService({ load: async () => [cand('SPEECH', 'TTS'), cand('VIDEO', 'TEXT_TO_VIDEO')] } as any, { enqueue: vi.fn() }, credits, { check: vi.fn() } as any);
    db.script.findFirst = vi.fn(async () => ({ id: 's', status: 'APPROVED', approvedVersionId: 'v1', config: { language: 'en' } })); db.scriptVersion.findFirst = vi.fn(async () => ({ id: 'v1', lines: [L('A'), L('B')] }));
    db.productionTier.findUnique = vi.fn(async () => ({ minQuality: 1 })); db.pricingConfig.findUnique = vi.fn(async () => ({ configured: true, creditValueMicroUsd: 1000, targetMarginBps: 0, overheadMicroUsd: 0, minPriceMicroUsd: 0 }));
    db.providerModel.findUnique = vi.fn(async () => ({ provider: { adapterKey: 'mock' } })); db.generationJob.findFirst = vi.fn(async () => null); db.generationJob.create = vi.fn(async (a: any) => { created.push(a.data); return { id: 'j' + created.length, ...a.data }; });
  });
  const q = { tier: 'ECONOMY', aspectRatio: '9:16' };
  it('estimate reports credits and whether the balance is enough', async () => { const e: any = await svc.estimate('o', 's', q); expect(e.totalCredits).toBeGreaterThan(0); expect(e.enoughCredits).toBe(false); expect(e.availableCredits).toBe(0); });
  it('refuses with 402 and starts nothing when credits are short', async () => {
    const e: any = await svc.estimate('o', 's', q); await expect(svc.submit('o', 'u', 's', { ...q, acceptedPriceMicroUsd: e.totalPriceMicroUsd })).rejects.toMatchObject({ status: 402 }); expect(created).toHaveLength(0);
  });
  it('holds credits, tags every job with the reservation, and releases them if job creation fails', async () => {
    credits.reserve = vi.fn(async (_o: string, n: number) => ({ id: 'res1', amount: n, duplicate: false })); const e: any = await svc.estimate('o', 's', q);
    const r = await svc.submit('o', 'u', 's', { ...q, acceptedPriceMicroUsd: e.totalPriceMicroUsd }); expect(r.creditsHeld).toBe(e.totalCredits); expect(created.every(j => j.reservationId === 'res1' && j.estimatedCredits > 0)).toBe(true);
    expect(created.reduce((n, j) => n + j.estimatedCredits, 0)).toBe(e.totalCredits);
    created = []; db.generationJob.create = vi.fn(async () => { throw new Error('db down'); }); await expect(svc.submit('o', 'u', 's', { ...q, acceptedPriceMicroUsd: e.totalPriceMicroUsd })).rejects.toThrow('db down'); expect(credits.release).toHaveBeenCalledWith('res1');
  });
});
