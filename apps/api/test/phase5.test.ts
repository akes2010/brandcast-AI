import { describe, it, expect, vi, beforeEach } from 'vitest';
const db: any = vi.hoisted(() => ({ generationJob: {}, mediaAsset: {}, script: {}, scriptVersion: {}, productionTier: {}, pricingConfig: {}, providerModel: {}, presenterProfile: {} }));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { planScenes } from '../src/production/planner';
import { canTransition, isTerminal, shouldRetry } from '../src/production/state';
import { JobRunner } from '../src/production/runner';
import { JobsService } from '../src/production/jobs.service';
import { PresentersService } from '../src/presenters/presenters.service';
import { MockAdapter } from '../src/production/mock.adapter';
import { InProcessQueue } from '../src/production/queue';

const L = (speaker: string, n: number) => ({ speaker, text: Array(n).fill('word').join(' ') });
describe('scene planner', () => {
  it('groups lines into scenes of at most ~10s without splitting a line', () => {
    const lines = [L('A', 12), L('B', 12), L('A', 12), L('B', 12)];                 // ~4.8s each
    const sc = planScenes(lines); expect(sc.map(s => [s.lineStart, s.lineEnd])).toEqual([[0, 1], [2, 3]]);
    expect(sc.every(s => s.estSec >= 3)).toBe(true); expect(sc[0].speakers).toEqual(['A', 'B']); expect(sc[0].chars).toBe(12 * 5 * 2 - 2);
  });
  it('keeps one oversize line as its own scene', () => { const sc = planScenes([L('A', 100), L('B', 5)]); expect(sc).toHaveLength(2); expect(sc[0].estSec).toBeGreaterThan(10); });
});
describe('state machine', () => {
  it('allows only legal transitions', () => {
    expect(canTransition('QUEUED', 'RUNNING')).toBe(true); expect(canTransition('SUCCEEDED', 'RUNNING')).toBe(false); expect(canTransition('FAILED', 'QUEUED')).toBe(false);
    expect(isTerminal('CANCELLED')).toBe(true); expect(isTerminal('RUNNING')).toBe(false);
  });
  it('retries only retryable errors under the attempt cap', () => { expect(shouldRetry(1, 3, true)).toBe(true); expect(shouldRetry(3, 3, true)).toBe(false); expect(shouldRetry(1, 3, false)).toBe(false); });
});

/** Tiny in-memory GenerationJob table honouring `where` on id/state so runner logic is really exercised. */
function memJobs(rows: any[]) {
  const match = (r: any, w: any) => Object.entries(w).every(([k, v]: any) => (v && typeof v === 'object' && 'in' in v ? v.in.includes(r[k]) : r[k] === v));
  db.generationJob.findUnique = vi.fn(async (a: any) => { const r = rows.find(x => x.id === a.where.id); return r ? { ...r, model: { provider: { adapterKey: r.adapterKey ?? 'mock' } } } : null; });
  db.generationJob.updateMany = vi.fn(async (a: any) => { const t = rows.filter(r => match(r, a.where)); t.forEach(r => { for (const [k, v] of Object.entries(a.data) as any) r[k] = v && typeof v === 'object' && 'increment' in v ? r[k] + v.increment : v; }); return { count: t.length }; });
  db.generationJob.update = vi.fn(async (a: any) => Object.assign(rows.find(x => x.id === a.where.id), a.data));
  db.mediaAsset.create = vi.fn(async () => ({ id: 'asset1' }));
}
const job = (o: any = {}) => ({ id: 'j1', orgId: 'o', state: 'QUEUED', attempts: 0, maxAttempts: 3, externalId: null, request: { capability: 'VIDEO', mode: 'TEXT_TO_VIDEO', model: 'm', text: 'hi' }, sceneIndex: 0, capability: 'VIDEO', createdBy: 'u', ...o });
const storage = { put: vi.fn(async () => {}), get: vi.fn(), delete: vi.fn() };
const regWith = (a: any) => ({ get: () => a }) as any;

describe('JobRunner', () => {
  let rows: any[]; beforeEach(() => { vi.clearAllMocks(); rows = [job()]; memJobs(rows); });
  it('runs a job to SUCCEEDED with the mock adapter and stores output under the org prefix', async () => {
    const r = new JobRunner(storage as any, regWith(new MockAdapter())); r.sleep = async () => {};
    expect(await r.run('j1')).toBe('done'); expect(rows[0]).toMatchObject({ state: 'SUCCEEDED', outputAssetId: 'asset1', attempts: 1 }); expect((storage.put.mock.calls[0] as any)[0]).toMatch(/^o\/jobs\/j1\./);
  });
  it('is a no-op for finished jobs (idempotent re-delivery)', async () => {
    rows[0].state = 'SUCCEEDED'; const ad = new MockAdapter(); const sub = vi.spyOn(ad, 'submit');
    expect(await new JobRunner(storage as any, regWith(ad)).run('j1')).toBe('done'); expect(sub).not.toHaveBeenCalled();
  });
  it('requeues retryable failures, then fails permanently at the cap', async () => {
    const bad: any = { submit: async () => { throw new Error('boom'); }, cancel: async () => {} };
    const r = new JobRunner(storage as any, regWith(bad)); r.sleep = async () => {};
    expect(await r.run('j1')).toBe('retry'); expect(rows[0].state).toBe('QUEUED'); expect(await r.run('j1')).toBe('retry'); expect(await r.run('j1')).toBe('done');
    expect(rows[0]).toMatchObject({ state: 'FAILED', attempts: 3 }); expect(rows[0].error).toContain('boom');
  });
  it('does not retry non-retryable provider errors', async () => {
    const ad: any = { submit: async () => ({ externalId: 'x' }), status: async () => ({ state: 'FAILED', error: { code: 'CONTENT_POLICY', message: 'blocked', retryable: false } }), cancel: async () => {} };
    expect(await new JobRunner(storage as any, regWith(ad)).run('j1')).toBe('done'); expect(rows[0]).toMatchObject({ state: 'FAILED', error: 'blocked' });
  });
  it('stops and cancels at the provider when the user cancels mid-run', async () => {
    const cancel = vi.fn(async () => {}); let n = 0;
    const ad: any = { submit: async () => ({ externalId: 'x' }), status: async () => { if (++n === 1) rows[0].state = 'CANCELLED'; return { state: 'RUNNING' }; }, cancel };
    const r = new JobRunner(storage as any, regWith(ad)); r.sleep = async () => {};
    expect(await r.run('j1')).toBe('done'); expect((cancel as any).mock.calls[0][0]).toBe('x'); expect(rows[0].state).toBe('CANCELLED'); expect(db.mediaAsset.create).not.toHaveBeenCalled();
  });
  it('fails cleanly when no adapter is installed for the provider', async () => {
    expect(await new JobRunner(storage as any, { get: () => undefined } as any).run('j1')).toBe('done'); expect(rows[0].state).toBe('FAILED');
  });
  it('times out into a retry', async () => {
    const ad: any = { submit: async () => ({ externalId: 'x' }), status: async () => ({ state: 'RUNNING' }), cancel: async () => {} };
    const r = new JobRunner(storage as any, regWith(ad)); r.sleep = async () => {}; r.maxPolls = 3; expect(await r.run('j1')).toBe('retry');
  });
});

describe('JobsService', () => {
  const lines = [L('Ada', 12), L('Tunde', 12)];
  const cand = (cap: string, mode: string) => ({ modelId: cap + 'm', providerId: 'p', providerName: 'Mock', modelKey: cap + 'k', capability: cap, modes: [mode], languages: ['en-NG'], maxDurationSec: 20, aspectRatios: ['9:16'], referenceImages: false, audio: false, lipSync: false,
    pricingUnit: 'PER_SECOND', unitCostMicroUsd: 1000, pricingVerified: true, quality: 5, providerEnabled: true, modelEnabled: true, health: 'UP' });
  let svc: JobsService; let credits: any; let settlement: any; let enq: any; let created: any[]; let cands: any[]; let script: any;
  beforeEach(() => {
    vi.clearAllMocks(); created = []; enq = { enqueue: vi.fn(async () => {}) }; cands = [cand('SPEECH', 'TTS'), cand('VIDEO', 'TEXT_TO_VIDEO')];
    script = { id: 's', orgId: 'o', status: 'APPROVED', approvedVersionId: 'v1', config: { language: 'en-NG' } };
    credits = { wallet: vi.fn(async () => ({ available: 100000, reserved: 0 })), reserve: vi.fn(async (_o: string, n: number) => ({ id: 'r1', amount: n, duplicate: false })), release: vi.fn(async () => ({})) }; settlement = { check: vi.fn(async () => {}) };
    svc = new JobsService({ load: async () => cands } as any, enq, credits, settlement);
    db.script.findFirst = vi.fn(async (a: any) => (a.where.orgId === 'o' ? script : null)); db.scriptVersion.findFirst = vi.fn(async () => ({ id: 'v1', lines }));
    db.productionTier.findUnique = vi.fn(async () => ({ minQuality: 1 })); db.pricingConfig.findUnique = vi.fn(async () => ({ configured: true, creditValueMicroUsd: 1000, targetMarginBps: 0, overheadMicroUsd: 0, minPriceMicroUsd: 0 }));
    db.providerModel.findUnique = vi.fn(async () => ({ provider: { adapterKey: 'mock' } }));
    db.generationJob.findFirst = vi.fn(async (a: any) => created.find(c => c.scriptVersionId === a.where.scriptVersionId && c.sceneIndex === a.where.sceneIndex && c.capability === a.where.capability) ?? null);
    db.generationJob.findMany = vi.fn(async (a: any) => created.filter(c => c.scriptVersionId === a.where.scriptVersionId && (a.where.OR ?? []).some((o: any) => o.sceneIndex === c.sceneIndex && o.capability === c.capability)));
    db.generationJob.create = vi.fn(async (a: any) => { const j = { id: 'job' + (created.length + 1), ...a.data }; created.push(j); return j; });
  });
  const q = { tier: 'ECONOMY', aspectRatio: '9:16' };
  it('refuses unapproved scripts and other orgs', async () => {
    script.status = 'DRAFT'; await expect(svc.estimate('o', 's', q)).rejects.toThrow('Approve the script'); script.status = 'APPROVED';
    await expect(svc.estimate('other', 's', q)).rejects.toThrow('not found');
  });
  it('blocks estimates until pricing is configured', async () => { db.pricingConfig.findUnique.mockResolvedValue(null); await expect(svc.estimate('o', 's', q)).rejects.toThrow('Pricing is not configured'); });
  it('estimate hides raw cost and states billing is not live', async () => {
    const e: any = await svc.estimate('o', 's', q); expect(e.totalPriceMicroUsd).toBeGreaterThan(0); expect(JSON.stringify(e)).not.toContain('costMicroUsd'); expect(e.totalCredits).toBeGreaterThan(0); expect(e.enoughCredits).toBe(true);
  });
  it('requires the accepted price to match (409) and creates nothing otherwise', async () => {
    await expect(svc.submit('o', 'u', 's', { ...q, acceptedPriceMicroUsd: 1 })).rejects.toThrow('price changed'); expect(created).toHaveLength(0); expect(enq.enqueue).not.toHaveBeenCalled();
  });
  it('refuses to start when a scene has no engine (no silent substitution)', async () => {
    cands = [cand('SPEECH', 'TTS')]; await expect(svc.submit('o', 'u', 's', { ...q, acceptedPriceMicroUsd: 0 })).rejects.toThrow('no available engine');
    expect(created).toHaveLength(0);
  });
  it('submits once; a repeat submit creates no duplicates; jobs are flagged mock', async () => {
    const total = ((await svc.estimate('o', 's', q)) as any).totalPriceMicroUsd;
    const a = await svc.submit('o', 'u', 's', { ...q, acceptedPriceMicroUsd: total }); expect(a.started).toBe(created.length); expect(created.every(j => j.isMock && j.orgId === 'o')).toBe(true);
    const n = created.length; const b = await svc.submit('o', 'u', 's', { ...q, acceptedPriceMicroUsd: total }); expect(b.started).toBe(0); expect(created).toHaveLength(n);
  });
  it('cancel is org-scoped', async () => { db.generationJob.updateMany = vi.fn(async () => ({ count: 0 })); await expect(svc.cancel('other', 'j')).rejects.toThrow(); expect(db.generationJob.updateMany.mock.calls[0][0].where.orgId).toBe('other'); });
});

describe('PresentersService consent', () => {
  let svc: PresentersService; beforeEach(() => { vi.clearAllMocks(); svc = new PresentersService(); db.presenterProfile.create = vi.fn(async (a: any) => a.data); db.mediaAsset.findFirst = vi.fn(async (a: any) => (a.where.orgId === 'o' ? { id: a.where.id } : null)); });
  const u = '11111111-1111-4111-8111-111111111111';
  it('rejects voice or avatar references without confirmed consent', async () => {
    await expect(svc.create('o', { name: 'A', language: 'en', voiceId: 'v1' })).rejects.toThrow('authorised'); await expect(svc.create('o', { name: 'A', language: 'en', avatarAssetId: u })).rejects.toThrow('authorised');
    expect(db.presenterProfile.create).not.toHaveBeenCalled();
  });
  it('accepts with consent, and rejects another org\'s avatar asset', async () => {
    await svc.create('o', { name: 'A', language: 'en', avatarAssetId: u, consentConfirmed: true }); expect(db.presenterProfile.create).toHaveBeenCalled();
    await expect(svc.create('other', { name: 'A', language: 'en', avatarAssetId: u, consentConfirmed: true })).rejects.toThrow('not found');
  });
  it('allows a plain presenter with no likeness or voice', async () => { await svc.create('o', { name: 'Plain', language: 'yo' }); expect(db.presenterProfile.create).toHaveBeenCalled(); });
});
describe('InProcessQueue', () => {
  it('runs the job and stops after done', async () => { const run = vi.fn(async () => 'done' as const); await new InProcessQueue({ run }).enqueue('x'); await new Promise(r => setTimeout(r, 20)); expect(run).toHaveBeenCalledTimes(1); });
});
