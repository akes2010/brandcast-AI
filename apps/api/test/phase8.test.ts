import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import http from 'http';
import { randomBytes, createHash, randomUUID } from 'crypto';
import type { AddressInfo } from 'net';
const db: any = vi.hoisted(() => ({}));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { SocialService } from '../src/social/social.service';
import { cleanHashtags } from '../src/social/platforms';
import { YouTubeAdapter } from '../src/social/youtube.adapter';
import { SocialError } from '../src/social/adapter';
import { decryptSecret } from '../src/common/security';

const KEY = randomBytes(32).toString('base64'); process.env.SECRETS_ENCRYPTION_KEY = KEY;
const ok = (r: any, w: any): boolean => Object.entries(w).every(([k, v]: any) => {
  if (k === 'orgId_platform_accountId') return ok(r, v);
  if (v !== null && typeof v === 'object' && !(v instanceof Date)) return 'in' in v ? v.in.includes(r[k]) : 'gt' in v ? r[k] > v.gt : 'lte' in v ? r[k] <= v.lte : true;
  return r[k] === v;
});
const inc = (d: any, r: any = {}) => Object.fromEntries(Object.entries(d).map(([k, v]: any) => [k, v && typeof v === 'object' && 'increment' in v ? (r[k] ?? 0) + v.increment : v]));
function mem(rows: any[]) {
  return { rows, findFirst: async (a: any) => rows.find(r => ok(r, a.where)) ?? null, findUnique: async (a: any) => rows.find(r => ok(r, a.where)) ?? null, findMany: async (a: any = {}) => rows.filter(r => ok(r, a.where ?? {})).slice(0, a.take ?? 1e9),
    create: async (a: any) => { const r = { id: a.data.id ?? randomUUID(), createdAt: new Date(), ...a.data }; rows.push(r); return r; },
    update: async (a: any) => Object.assign(rows.find(r => ok(r, a.where))!, inc(a.data, rows.find(r => ok(r, a.where)))),
    updateMany: async (a: any) => { const t = rows.filter(r => ok(r, a.where)); t.forEach(r => Object.assign(r, inc(a.data, r))); return { count: t.length }; },
    deleteMany: async (a: any) => { const t = rows.filter(r => ok(r, a.where)); t.forEach(r => rows.splice(rows.indexOf(r), 1)); return { count: t.length }; },
    upsert: async (a: any) => { const w = a.where.orgId_platform_accountId ?? a.where; const e = rows.find(r => ok(r, w)); if (e) return Object.assign(e, a.update); const r = { id: randomUUID(), createdAt: new Date(), ...a.create }; rows.push(r); return r; } };
}
const fakeAdapter = () => ({ platform: 'YOUTUBE', configured: () => true, authUrl: vi.fn(() => 'https://accounts.example/auth'), exchange: vi.fn(async () => ({ accessToken: 'AT-secret', refreshToken: 'RT-secret', expiresAt: new Date(Date.now() + 3600_000), accountId: 'UC1', accountName: 'My Channel', scopes: 'x' })),
  refresh: vi.fn(async () => ({ accessToken: 'AT2', refreshToken: 'RT-secret', expiresAt: new Date(Date.now() + 3600_000) })), publish: vi.fn(async () => ({ externalId: 'vid1', url: 'https://youtu.be/vid1' })), revoke: vi.fn(async () => {}) });

describe('hashtags', () => { it('cleans, dedupes and caps', () => { expect(cleanHashtags(['#Farm', 'farm', ' Solar Pump! ', '##', 'a'.repeat(50)])).toEqual(['Farm', 'SolarPump', 'a'.repeat(30)]); expect(cleanHashtags(Array.from({ length: 30 }, (_, i) => `t${i}`))).toHaveLength(15); }); });

describe('SocialService (in-memory tables, fake adapter)', () => {
  let svc: SocialService, ad: ReturnType<typeof fakeAdapter>, storage: any;
  const org = 'o1', user = 'u1', rid = '11111111-1111-4111-8111-111111111111';
  beforeEach(() => {
    vi.clearAllMocks(); ad = fakeAdapter(); storage = { get: vi.fn(async () => Buffer.from('video-bytes')) };
    Object.assign(db, { oAuthState: mem([]), socialConnection: mem([]), publishJob: mem([]), mediaAsset: mem([{ id: 'a1', orgId: org, storageKey: 'o1/renders/x.mp4', mime: 'video/mp4' }]), auditLog: mem([]),
      renderJob: mem([{ id: rid, orgId: org, state: 'SUCCEEDED', videoAssetId: 'a1', captionAssetId: 'a2', thumbAssetId: 'a3' }, { id: '22222222-2222-4222-8222-222222222222', orgId: 'other', state: 'SUCCEEDED', videoAssetId: 'a9' }]) });
    svc = new SocialService(storage, { get: (p: string) => (p === 'YOUTUBE' ? ad : undefined) } as any);
  });
  const connect = async () => { const { } = await svc.startConnect(org, user, 'YOUTUBE'); const st = db.oAuthState.rows[0].state; return svc.finishConnect(org, user, st, 'code1'); };
  const body = (o: any = {}) => ({ renderJobId: rid, platform: 'YOUTUBE', title: 'Hi', description: 'Desc', hashtags: ['#Farm'], ...o });

  it('OAuth: PKCE challenge is S256 of the stored verifier; state is single use, user-bound, org-bound and expires', async () => {
    await svc.startConnect(org, user, 'YOUTUBE'); const row = db.oAuthState.rows[0]; const challenge = (ad.authUrl as any).mock.calls[0][0].challenge as string; expect(challenge).toBe(createHash('sha256').update(decryptSecret(row.codeVerifier, KEY)).digest('base64url'));
    await expect(svc.finishConnect(org, 'attacker', row.state, 'c')).rejects.toThrow('invalid'); await expect(svc.finishConnect('other', user, row.state, 'c')).rejects.toThrow('invalid');
    await svc.finishConnect(org, user, row.state, 'c'); await expect(svc.finishConnect(org, user, row.state, 'c')).rejects.toThrow('invalid');
    await svc.startConnect(org, user, 'YOUTUBE'); db.oAuthState.rows[0].expiresAt = new Date(Date.now() - 1000); await expect(svc.finishConnect(org, user, db.oAuthState.rows[0].state, 'c')).rejects.toThrow('expired');
  });
  it('tokens are encrypted at rest and never returned', async () => {
    const c: any = await connect(); const row = db.socialConnection.rows[0]; expect(row.encryptedAccess).not.toContain('AT-secret'); expect(decryptSecret(row.encryptedAccess, KEY)).toBe('AT-secret'); expect(JSON.stringify(c)).not.toMatch(/secret|encrypted/i);
    expect(JSON.stringify(await svc.connections(org))).not.toMatch(/secret|encrypted/i); expect(await svc.connections('other')).toEqual([]);
  });
  it('unconfigured or unsupported platforms are refused with a clear message', async () => {
    ad.configured = () => false; await expect(svc.startConnect(org, user, 'YOUTUBE')).rejects.toThrow('not configured'); await expect(svc.startConnect(org, user, 'TIKTOK')).rejects.toThrow('not available');
  });
  it('platform matrix is honest: only YouTube is built, others manual', () => { const m = svc.platforms(); expect(m.find(p => p.key === 'YOUTUBE')!.directPublishBuilt).toBe(true); expect(m.filter(p => p.directPublishBuilt)).toHaveLength(1); expect(m.find(p => p.key === 'TIKTOK')!.configured).toBe(false); });
  it('publish validates ownership, title length, caption, hashtags and AI disclosure', async () => {
    await expect(svc.createPublish(org, user, body({ renderJobId: '22222222-2222-4222-8222-222222222222' }))).rejects.toThrow('not found');
    await expect(svc.createPublish(org, user, body({ title: 'x'.repeat(101) }))).rejects.toThrow(); await expect(svc.createPublish(org, user, body({ description: 'x'.repeat(4990), hashtags: ['a', 'b', 'c', 'd'] }))).rejects.toThrow('too long');
    const r = await svc.createPublish(org, user, body()); const j = db.publishJob.rows[0]; expect(j.description).toBe('Desc\n\n#Farm\n\nThis video was created with AI.'); expect(r.mode).toBe('MANUAL');
    await svc.createPublish(org, user, body({ aiDisclosure: false })); expect(db.publishJob.rows[1].description).not.toContain('created with AI');
  });
  it('without an active connection, or for a platform with no adapter, a manual package is prepared (no direct publish claimed)', async () => {
    const a = await svc.createPublish(org, user, body()); expect(a).toMatchObject({ mode: 'MANUAL', state: 'READY_MANUAL' }); const b = await svc.createPublish(org, user, body({ platform: 'TIKTOK' })); expect(b.mode).toBe('MANUAL');
    const pkg: any = await svc.manualPackage(org, a.id); expect(pkg.assets).toEqual({ video: 'a1', captions: 'a2', thumbnail: 'a3' }); await expect(svc.manualPackage('other', a.id)).rejects.toThrow('Not found');
  });
  it('scheduling window is enforced and a scheduled direct post waits until due', async () => {
    const c: any = await connect(); await expect(svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 30_000).toISOString() }))).rejects.toThrow('2 minutes'); await expect(svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 100 * 86400_000).toISOString() }))).rejects.toThrow('90 days');
    const r = await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() })); expect(r).toMatchObject({ mode: 'DIRECT', state: 'SCHEDULED' }); await svc.processDue(); expect(ad.publish).not.toHaveBeenCalled();
    await svc.processDue(new Date(Date.now() + 2 * 3600_000)); expect(ad.publish).toHaveBeenCalledTimes(1); expect(db.publishJob.rows[0]).toMatchObject({ state: 'PUBLISHED', externalId: 'vid1' }); expect((ad.publish as any).mock.calls[0][1]).toMatchObject({ privacy: 'private', mime: 'video/mp4' });
  });
  it('two scheduler ticks at once publish a post only once', async () => {
    const c: any = await connect(); await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() })); const later = new Date(Date.now() + 2 * 3600_000);
    await Promise.all([svc.processDue(later), svc.processDue(later), svc.processDue(later)]); expect(ad.publish).toHaveBeenCalledTimes(1);
  });
  it('retries retryable errors with backoff, then fails permanently', async () => {
    const c: any = await connect(); await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() })); ad.publish.mockRejectedValue(new SocialError('RATE_LIMIT', 'quota', true));
    let t = Date.now() + 2 * 3600_000; for (let i = 0; i < 3; i++) { await svc.processDue(new Date(t)); t += 3600_000; }
    expect(ad.publish).toHaveBeenCalledTimes(3); expect(db.publishJob.rows[0]).toMatchObject({ state: 'FAILED', attempts: 3 }); expect(db.publishJob.rows[0].error).toContain('quota');
  });
  it('an auth failure fails the post without retry and flags the connection', async () => {
    const c: any = await connect(); await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() })); ad.publish.mockRejectedValue(new SocialError('AUTH', 'revoked', false));
    await svc.processDue(new Date(Date.now() + 2 * 3600_000)); expect(db.publishJob.rows[0].state).toBe('FAILED'); expect(db.socialConnection.rows[0].status).toBe('ERROR'); expect(ad.publish).toHaveBeenCalledTimes(1);
  });
  it('refreshes an expiring token before publishing; a rejected refresh revokes the connection', async () => {
    const c: any = await connect(); db.socialConnection.rows[0].expiresAt = new Date(Date.now() + 10_000); await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() }));
    await svc.processDue(new Date(Date.now() + 2 * 3600_000)); expect(ad.refresh).toHaveBeenCalledWith('RT-secret'); expect((ad.publish as any).mock.calls[0][0].accessToken).toBe('AT2');
    await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() })); db.socialConnection.rows[0].expiresAt = new Date(Date.now() + 10_000); ad.refresh.mockRejectedValue(new SocialError('AUTH', 'invalid_grant', false));
    await svc.processDue(new Date(Date.now() + 2 * 3600_000)); expect(db.socialConnection.rows[0].status).toBe('ERROR'); expect(db.publishJob.rows[1].state).toBe('FAILED');
  });
  it('cancel works only for scheduled posts and is org-scoped', async () => {
    const c: any = await connect(); const r = await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() })); await expect(svc.cancel('other', r.id)).rejects.toThrow('Only scheduled'); await svc.cancel(org, r.id); expect(db.publishJob.rows[0].state).toBe('CANCELLED'); await expect(svc.cancel(org, r.id)).rejects.toThrow();
  });
  it('disconnect revokes at the platform, wipes stored tokens and cancels pending posts', async () => {
    const c: any = await connect(); await svc.createPublish(org, user, body({ connectionId: c.id, scheduledAt: new Date(Date.now() + 3600_000).toISOString() })); await expect(svc.disconnect('other', user, c.id)).rejects.toThrow('not found');
    await svc.disconnect(org, user, c.id); const row = db.socialConnection.rows[0]; expect(ad.revoke).toHaveBeenCalled(); expect(row).toMatchObject({ encryptedAccess: null, encryptedRefresh: null, status: 'REVOKED' }); expect(db.publishJob.rows[0].state).toBe('CANCELLED');
    await svc.createPublish(org, user, body({ connectionId: c.id })); expect(db.publishJob.rows.at(-1).mode).toBe('MANUAL');
  });
});

describe('YouTubeAdapter against a LOCAL FAKE server (written from the documentation; not live YouTube)', () => {
  let srv: http.Server, base: string; const seen: any[] = []; let mode = 'ok';
  beforeAll(async () => {
    srv = http.createServer((req, res) => { const chunks: Buffer[] = []; req.on('data', c => chunks.push(c)); req.on('end', () => { const body = Buffer.concat(chunks); seen.push({ method: req.method, url: req.url, headers: req.headers, body });
      const json = (s: number, o: any, h: any = {}) => { res.writeHead(s, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(o)); };
      if (req.url!.startsWith('/token')) return mode === 'badgrant' ? json(400, { error: 'invalid_grant' }) : json(200, { access_token: 'A', refresh_token: 'R', expires_in: 3600, scope: 's' });
      if (req.url!.startsWith('/api/channels')) return json(200, { items: [{ id: 'UC9', snippet: { title: 'Chan' } }] });
      if (req.url!.startsWith('/upload/videos')) return mode === '401' ? json(401, {}) : mode === '503' ? json(503, {}) : mode === 'quota' ? json(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }) : (res.writeHead(200, { location: `${base}/session/1` }), res.end());
      if (req.url!.startsWith('/session/1')) return json(200, { id: 'VID42' });
      res.writeHead(200); res.end(); }); });
    await new Promise<void>(r => srv.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  });
  afterAll(() => { srv.close(); });
  const mk = () => new YouTubeAdapter({ clientId: 'cid', clientSecret: 'sec' }, { authBase: `${base}/auth`, tokenUrl: `${base}/token`, apiBase: `${base}/api`, uploadBase: `${base}/upload`, revokeUrl: `${base}/revoke` });
  const vid = { data: Buffer.from('0123456789'), mime: 'video/mp4', title: 'T', description: 'D', tags: ['a'], privacy: 'private' as const };
  beforeEach(() => { seen.length = 0; mode = 'ok'; });
  it('builds an auth URL with PKCE, state, offline access and the upload scope', () => { const u = new URL(mk().authUrl({ state: 'S', challenge: 'C', redirectUri: 'https://app/cb' })); expect(Object.fromEntries(u.searchParams)).toMatchObject({ client_id: 'cid', state: 'S', code_challenge: 'C', code_challenge_method: 'S256', access_type: 'offline', response_type: 'code', redirect_uri: 'https://app/cb' }); expect(u.searchParams.get('scope')).toContain('youtube.upload'); });
  it('exchanges the code with the verifier and reads the channel', async () => { const r = await mk().exchange('CODE', 'VER', 'https://app/cb'); expect(r).toMatchObject({ accessToken: 'A', refreshToken: 'R', accountId: 'UC9', accountName: 'Chan' }); const form = new URLSearchParams(seen[0].body.toString()); expect(form.get('code_verifier')).toBe('VER'); expect(form.get('grant_type')).toBe('authorization_code'); expect(seen[1].headers.authorization).toBe('Bearer A'); });
  it('uploads with the resumable protocol: metadata first, then the bytes', async () => {
    const r = await mk().publish({ accessToken: 'A' }, vid); expect(r).toEqual({ externalId: 'VID42', url: 'https://www.youtube.com/watch?v=VID42' });
    const init = seen[0]; expect(init.url).toContain('uploadType=resumable'); expect(init.headers['x-upload-content-length']).toBe('10'); expect(JSON.parse(init.body.toString())).toMatchObject({ snippet: { title: 'T', tags: ['a'] }, status: { privacyStatus: 'private', selfDeclaredMadeForKids: false } });
    expect(seen[1].method).toBe('PUT'); expect(seen[1].body.toString()).toBe('0123456789');
  });
  it('maps platform failures to retryable or permanent errors', async () => {
    for (const [m, code, retry] of [['401', 'AUTH', false], ['503', 'PLATFORM', true], ['quota', 'RATE_LIMIT', true]] as const) { mode = m; await expect(mk().publish({ accessToken: 'A' }, vid)).rejects.toMatchObject({ code, retryable: retry }); }
    mode = 'badgrant'; await expect(mk().refresh('R')).rejects.toMatchObject({ code: 'AUTH', retryable: false });
  });
  it('refresh keeps the existing refresh token when Google does not return a new one', async () => { const t = await new YouTubeAdapter({ clientId: 'c', clientSecret: 's' }, { authBase: base, tokenUrl: `${base}/token`, apiBase: base, uploadBase: base, revokeUrl: base }).refresh('OLD'); expect(t.accessToken).toBe('A'); });
});
