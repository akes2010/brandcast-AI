import { describe, it, expect, vi, beforeEach } from 'vitest';
const db: any = vi.hoisted(() => ({ provider: {}, providerModel: {}, auditLog: {} }));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { route, priceFor, costFor, Cand, Req } from '../src/routing/router';
import { ProvidersService, publicProvider } from '../src/providers/providers.service';
import { SuperAdminGuard } from '../src/admin/admin.guard';
import { decryptSecret } from '../src/common/security';
import { randomBytes } from 'crypto';

const cand = (o: Partial<Cand> = {}): Cand => ({ modelId: 'm', providerId: 'p', providerName: 'P', modelKey: 'k', capability: 'VIDEO', modes: ['TEXT_TO_VIDEO'], languages: [], maxDurationSec: 10, aspectRatios: ['9:16', '16:9'],
  referenceImages: false, audio: false, lipSync: false, pricingUnit: 'PER_SECOND', unitCostMicroUsd: 50_000, pricingVerified: true, quality: 5, providerEnabled: true, modelEnabled: true, health: 'UP', ...o });
const req: Req = { tier: 'STANDARD', capability: 'VIDEO', mode: 'TEXT_TO_VIDEO', durationSec: 30, aspectRatio: '9:16' };
const tier = { minQuality: 4 }; const pricing = { targetMarginBps: 4000, overheadMicroUsd: 0, minPriceMicroUsd: 0 };

describe('pricing formula', () => {
  it('cost / (1 - margin), rounded up, with floor', () => {
    expect(priceFor(600_000, pricing)).toBe(1_000_000);
    expect(priceFor(1, pricing)).toBe(2);
    expect(priceFor(100, { ...pricing, minPriceMicroUsd: 5000 })).toBe(5000);
    expect(priceFor(600_000, { ...pricing, overheadMicroUsd: 60_000 })).toBe(1_100_000);
    expect(priceFor(5, null)).toBeNull();
    expect(() => priceFor(5, { ...pricing, targetMarginBps: 10000 })).toThrow();
  });
  it('cost by unit and segments', () => {
    expect(costFor(cand(), req)).toEqual({ cost: 1_500_000, segments: 3 });
    expect(costFor(cand({ pricingUnit: 'PER_VIDEO', unitCostMicroUsd: 200_000 }), req)).toEqual({ cost: 600_000, segments: 3 });
    expect(costFor(cand({ pricingUnit: 'PER_MINUTE', unitCostMicroUsd: 100_000 }), { ...req, durationSec: 61 }).cost).toBe(200_000);
    expect(costFor(cand({ pricingUnit: 'PER_1K_CHARS', unitCostMicroUsd: 10_000 }), { ...req, chars: 2500 }).cost).toBe(25_000);
  });
});
describe('routing', () => {
  it('excludes disabled, down, unverified-price, wrong mode/ratio/language/reference candidates with reasons', () => {
    const r = route([cand({ providerEnabled: false }), cand({ health: 'DOWN' }), cand({ pricingVerified: false }), cand({ modes: ['IMAGE_TO_VIDEO'] }), cand({ aspectRatios: ['1:1'] }),
      cand({ modelKey: 'lang' }), cand({ modelKey: 'ref' })], { ...req, language: 'yo', needsReference: true }, tier, pricing);
    expect(r.chosen).toBeNull(); expect(r.excluded.map(e => e.reason)).toEqual(expect.arrayContaining(['Provider disabled', 'Provider currently unavailable', 'Pricing not verified by an administrator', 'Mode TEXT_TO_VIDEO not supported', 'Language support not configured']));
  });
  it('ECONOMY picks cheapest meeting tier; PREMIUM picks highest quality', () => {
    const cs = [cand({ modelId: 'cheap', quality: 4, unitCostMicroUsd: 10_000 }), cand({ modelId: 'mid', quality: 6, unitCostMicroUsd: 30_000 }), cand({ modelId: 'top', quality: 9, unitCostMicroUsd: 90_000 })];
    expect(route(cs, { ...req, tier: 'ECONOMY' }, { minQuality: 1 }, pricing).chosen!.modelId).toBe('cheap');
    expect(route(cs, { ...req, tier: 'STANDARD' }, { minQuality: 5 }, pricing).chosen!.modelId).toBe('mid');
    expect(route(cs, { ...req, tier: 'PREMIUM' }, { minQuality: 8 }, pricing).chosen!.modelId).toBe('top');
  });
  it('never silently upgrades: tier with no qualifying engine returns none plus alternatives', () => {
    const r = route([cand({ modelId: 'top', quality: 9 })], { ...req, tier: 'ECONOMY' }, { minQuality: 1, maxCostPerJobMicroUsd: 100 }, pricing);
    expect(r.chosen).toBeNull(); expect(r.alternatives).toHaveLength(1); expect(r.message).toContain('confirmation');
  });
  it('flags over-budget without changing the choice', () => {
    const r = route([cand({ unitCostMicroUsd: 100_000 })], { ...req, budgetMicroUsd: 1000 }, tier, pricing);
    expect(r.chosen).not.toBeNull(); expect(r.withinBudget).toBe(false);
  });
  it('states limitations honestly (segments, identity consistency)', () => {
    const r = route([cand({ capability: 'AVATAR', modes: ['AVATAR_TALK'], referenceImages: true })], { ...req, capability: 'AVATAR', mode: 'AVATAR_TALK', needsReference: true }, tier, pricing);
    expect(r.chosen!.limitations.join(' ')).toMatch(/segments/); expect(r.chosen!.limitations.join(' ')).toMatch(/Identity consistency/);
  });
  it('returns cost but null price when pricing is unconfigured', () => expect(route([cand()], req, tier, null).chosen!.priceMicroUsd).toBeNull());
});
describe('providers service', () => {
  const key = randomBytes(32).toString('base64'); let svc: ProvidersService;
  beforeEach(() => { vi.clearAllMocks(); process.env.SECRETS_ENCRYPTION_KEY = key; svc = new ProvidersService(); svc.validateUrl = async () => ({});
    db.provider.findUnique = vi.fn().mockResolvedValue(null); db.auditLog.create = vi.fn(); db.provider.create = vi.fn().mockImplementation(async (a: any) => ({ id: 'p1', ...a.data })); });
  it('encrypts the credential, never returns it, audits without the secret', async () => {
    const out: any = await svc.create('admin1', { name: 'X', baseUrl: 'https://api.x.com', credential: 'sk-secret-9999' });
    const stored = db.provider.create.mock.calls[0][0].data;
    expect(stored.encryptedCredential).not.toContain('secret'); expect(decryptSecret(stored.encryptedCredential, key)).toBe('sk-secret-9999'); expect(stored.enabled).toBe(false);
    expect(JSON.stringify(out)).not.toContain('sk-secret'); expect(out.credential).toBe('••••••••9999');
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain('sk-secret');
  });
  it('rejects non-https and unsafe base URLs', async () => {
    await expect(svc.create('a', { name: 'X', baseUrl: 'http://api.x.com' })).rejects.toThrow('HTTPS');
    const { UnsafeUrlError } = await import('../src/common/ssrf'); svc.validateUrl = async () => { throw new UnsafeUrlError('Address not allowed'); };
    await expect(svc.create('a', { name: 'X', baseUrl: 'https://10.0.0.1' })).rejects.toThrow('rejected');
  });
  it('a price edit un-verifies the model; verify sets the timestamp', async () => {
    db.providerModel.findUnique = vi.fn().mockResolvedValue({ unitCostMicroUsd: 100, pricingUnit: 'PER_SECOND' }); db.providerModel.update = vi.fn().mockImplementation(async (a: any) => a.data);
    await svc.updateModel('a', 'm', { unitCostMicroUsd: 200 }); expect(db.providerModel.update.mock.calls[0][0].data.pricingVerifiedAt).toBeNull();
    await svc.updateModel('a', 'm', { quality: 7 }); expect('pricingVerifiedAt' in db.providerModel.update.mock.calls[1][0].data).toBe(false);
    db.providerModel.update.mockResolvedValue({ pricingUnit: 'PER_SECOND', unitCostMicroUsd: 200 }); await svc.verifyPricing('a', 'm');
    expect(db.providerModel.update.mock.calls[2][0].data.pricingVerifiedAt).toBeInstanceOf(Date);
  });
  it('publicProvider masks credentials', () => expect(publicProvider({ name: 'n', encryptedCredential: 'blob', credentialLast4: 'abcd' })).toEqual({ name: 'n', credential: '••••••••abcd' }));
});
describe('SuperAdminGuard', () => {
  const ctx = (u: any) => ({ switchToHttp: () => ({ getRequest: () => ({ user: u }) }) }) as any;
  it('blocks ordinary users, allows super admins', () => { const g = new SuperAdminGuard(); expect(() => g.canActivate(ctx({ isSuperAdmin: false }))).toThrow(); expect(() => g.canActivate(ctx(undefined))).toThrow(); expect(g.canActivate(ctx({ isSuperAdmin: true }))).toBe(true); });
});
