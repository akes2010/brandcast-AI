import { Injectable, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';

export class InsufficientCredits extends Error { constructor() { super('Not enough credits'); } }
export interface Tx { query(sql: string, params?: any[]): Promise<any[]>; exec(sql: string, params?: any[]): Promise<void> }
export interface Store { transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>; query(sql: string, params?: any[]): Promise<any[]> }
export const CREDIT_STORE = 'CREDIT_STORE';
export const isDuplicate = (e: any) => e?.code === '23505' || e?.meta?.code === '23505' || /duplicate key|unique constraint/i.test(String(e?.message));

/** Production store: runs the same SQL through Prisma. */
export class PrismaStore implements Store {
  constructor(private p: any) {}
  query(sql: string, params: any[] = []) { return this.p.$queryRawUnsafe(sql, ...params); }
  transaction<T>(fn: (tx: Tx) => Promise<T>) {
    return this.p.$transaction((t: any) => fn({ query: (s, a = []) => t.$queryRawUnsafe(s, ...a), exec: async (s, a = []) => { await t.$executeRawUnsafe(s, ...a); } }), { maxWait: 5000, timeout: 15000 });
  }
}
const ENSURE = `INSERT INTO "CreditWallet"("orgId", available, reserved, "updatedAt") VALUES ($1, 0, 0, now()) ON CONFLICT ("orgId") DO NOTHING`;
const MOVE = `UPDATE "CreditWallet" SET available = available + $2::int, reserved = reserved + $3::int, "updatedAt" = now()
  WHERE "orgId" = $1 AND available + $2::int >= 0 AND reserved + $3::int >= 0 RETURNING available, reserved`;
const LEDGER = `INSERT INTO "CreditLedger"(id, "orgId", type, "availableDelta", "reservedDelta", "availableAfter", "reservedAfter", "referenceType", "referenceId", "idempotencyKey", reason, "createdBy")
  VALUES ($1, $2, $3, $4::int, $5::int, $6::int, $7::int, $8, $9, $10, $11, $12)`;
interface Entry { type: string; key: string; refType?: string; refId?: string; reason?: string; by?: string }

/**
 * Every balance change is ONE transaction: a conditional UPDATE (so overspend is impossible even under concurrency)
 * plus an append-only ledger row with a UNIQUE idempotency key (so a replay rolls the whole change back).
 */
@Injectable()
export class CreditsService {
  constructor(@Inject(CREDIT_STORE) private store: Store) {}

  private async move(tx: Tx, orgId: string, availD: number, resD: number, e: Entry) {
    await tx.exec(ENSURE, [orgId]);
    const rows = await tx.query(MOVE, [orgId, availD, resD]); if (!rows.length) throw new InsufficientCredits();
    await tx.exec(LEDGER, [randomUUID(), orgId, e.type, availD, resD, rows[0].available, rows[0].reserved, e.refType ?? null, e.refId ?? null, e.key, e.reason ?? null, e.by ?? null]);
  }
  private async once<T>(existing: () => Promise<T | null>, work: () => Promise<T>): Promise<T> {
    const e = await existing(); if (e) return e;
    try { return await work(); } catch (err) { if (isDuplicate(err)) { const e2 = await existing(); if (e2) return e2; } throw err; }
  }
  private ledgerHas = async (key: string) => ((await this.store.query(`SELECT 1 FROM "CreditLedger" WHERE "idempotencyKey" = $1`, [key])).length > 0);

  async wallet(orgId: string) { const r = await this.store.query(`SELECT available, reserved FROM "CreditWallet" WHERE "orgId" = $1`, [orgId]); return { available: r[0]?.available ?? 0, reserved: r[0]?.reserved ?? 0 }; }
  async ledger(orgId: string, limit = 50, before?: string) {
    return this.store.query(`SELECT id, type, "availableDelta", "reservedDelta", "availableAfter", "referenceType", "referenceId", reason, "createdAt" FROM "CreditLedger"
      WHERE "orgId" = $1 AND ($2::timestamp IS NULL OR "createdAt" < $2::timestamp) ORDER BY "createdAt" DESC, id DESC LIMIT $3::int`, [orgId, before ?? null, Math.min(200, Math.max(1, limit))]);
  }
  /** Adds credits. Safe to call repeatedly with the same key. */
  async grant(orgId: string, amount: number, type: 'PURCHASE' | 'GRANT', key: string, refId?: string, reason?: string): Promise<{ duplicate: boolean }> {
    if (!Number.isInteger(amount) || amount <= 0) throw new Error('Invalid amount');
    if (await this.ledgerHas(key)) return { duplicate: true };
    return this.once<{ duplicate: boolean }>(async () => ((await this.ledgerHas(key)) ? { duplicate: true } : null), async () => { await this.store.transaction(tx => this.move(tx, orgId, amount, 0, { type, key, refType: 'payment', refId, reason })); return { duplicate: false }; });
  }
  /** Manual admin correction (positive or negative). A negative adjustment can never take the balance below zero. */
  async adjust(orgId: string, delta: number, reason: string, by: string) {
    if (!Number.isInteger(delta) || delta === 0) throw new Error('Invalid amount'); if (reason.trim().length < 5) throw new Error('A reason is required');
    await this.store.transaction(tx => this.move(tx, orgId, delta, 0, { type: 'ADJUSTMENT', key: `adjust:${randomUUID()}`, reason, by }));
  }
  /** Holds credits for a job batch. Same ref returns the same reservation without charging twice. Throws InsufficientCredits. */
  async reserve(orgId: string, amount: number, ref: string, by?: string): Promise<{ id: string; amount: number; duplicate: boolean }> {
    if (!Number.isInteger(amount) || amount <= 0) throw new Error('Invalid amount');
    let useRef = ref;
    const existing = async (): Promise<{ id: string; amount: number; duplicate: boolean } | null> => {
      const r = await this.store.query(`SELECT id, "orgId", amount, status FROM "CreditReservation" WHERE ref = $1`, [useRef]);
      if (!r.length) return null;
      if (r[0].orgId !== orgId) throw new Error('Reservation belongs to another organisation');
      if (r[0].status !== 'HELD') return null;   // a finished reservation must never absorb new jobs; use a fresh ref
      return { id: r[0].id as string, amount: r[0].amount as number, duplicate: true };
    };
    if (await this.store.query(`SELECT 1 FROM "CreditReservation" WHERE ref = $1 AND status <> 'HELD'`, [ref]).then(r => r.length > 0)) useRef = `${ref}:${randomUUID().slice(0, 8)}`;
    return this.once(existing, () => this.store.transaction(async tx => {
      const id = randomUUID(); await this.move(tx, orgId, -amount, amount, { type: 'RESERVE', key: `reserve:${useRef}`, refType: 'reservation', refId: id, by });
      await tx.exec(`INSERT INTO "CreditReservation"(id, "orgId", amount, status, "settledAmount", ref, "updatedAt") VALUES ($1, $2, $3::int, 'HELD', 0, $4, now())`, [id, orgId, amount, useRef]);
      return { id, amount, duplicate: false };
    }));
  }
  /** Charges `actual` (<= reserved) and returns the rest. Only the first call has any effect. */
  async settle(reservationId: string, actual: number): Promise<{ changed: boolean }> {
    return this.store.transaction(async tx => {
      const r = await tx.query(`UPDATE "CreditReservation" SET status = 'SETTLED', "settledAmount" = $2::int, "updatedAt" = now() WHERE id = $1 AND status = 'HELD' AND $2::int >= 0 AND $2::int <= amount RETURNING "orgId", amount`, [reservationId, actual]);
      if (!r.length) return { changed: false };
      await this.move(tx, r[0].orgId, r[0].amount - actual, -r[0].amount, { type: 'SETTLE', key: `settle:${reservationId}`, refType: 'reservation', refId: reservationId }); return { changed: true };
    });
  }
  async release(reservationId: string): Promise<{ changed: boolean }> {
    return this.store.transaction(async tx => {
      const r = await tx.query(`UPDATE "CreditReservation" SET status = 'RELEASED', "updatedAt" = now() WHERE id = $1 AND status = 'HELD' RETURNING "orgId", amount`, [reservationId]);
      if (!r.length) return { changed: false };
      await this.move(tx, r[0].orgId, r[0].amount, -r[0].amount, { type: 'RELEASE', key: `release:${reservationId}`, refType: 'reservation', refId: reservationId }); return { changed: true };
    });
  }
  /** Returns the charged amount for an already-settled reservation. Cannot be applied twice. */
  async refundSettled(reservationId: string, reason: string, by?: string): Promise<{ changed: boolean }> {
    return this.store.transaction(async tx => {
      const r = await tx.query(`UPDATE "CreditReservation" SET status = 'REFUNDED', "updatedAt" = now() WHERE id = $1 AND status = 'SETTLED' RETURNING "orgId", "settledAmount"`, [reservationId]);
      if (!r.length) return { changed: false };
      await this.move(tx, r[0].orgId, r[0].settledAmount, 0, { type: 'REFUND', key: `refund:${reservationId}`, refType: 'reservation', refId: reservationId, reason, by }); return { changed: true };
    });
  }
}
