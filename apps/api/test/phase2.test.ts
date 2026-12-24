import { describe, it, expect, vi, beforeEach } from 'vitest';
const db: any = vi.hoisted(() => ({ brandProfile: {}, product: {}, knowledgeFact: {}, knowledgeDocument: {}, mediaAsset: {}, project: {} }));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { isPrivateIp, resolveSafe, htmlToText } from '../src/common/ssrf';
import { validateUpload } from '../src/common/uploads';
import { assessReadiness } from '../src/brands/readiness';
import { BrandsService } from '../src/brands/brands.service';
import { LocalStorage } from '../src/storage/storage';
import { hasRole } from '../src/tenancy/policy';

const pub = async () => [{ address: '93.184.216.34', family: 4 }];
describe('SSRF protection', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])('blocks %s', ip => expect(isPrivateIp(ip)).toBe(true));
  it.each(['8.8.8.8', '93.184.216.34', '2606:4700::1111'])('allows %s', ip => expect(isPrivateIp(ip)).toBe(false));
  it.each(['file:///etc/passwd', 'ftp://x.com', 'http://user:pw@x.com', 'http://x.com:8080', 'http://localhost', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://metadata.internal'])('rejects %s', async u => {
    await expect(resolveSafe(u, pub)).rejects.toThrow();
  });
  it('rejects hostnames that resolve to private addresses (DNS tricks)', async () => {
    await expect(resolveSafe('https://evil.example', async () => [{ address: '10.0.0.5', family: 4 }])).rejects.toThrow('Address not allowed');
    await expect(resolveSafe('https://mixed.example', async () => [{ address: '8.8.8.8', family: 4 }, { address: '127.0.0.1', family: 4 }])).rejects.toThrow();
  });
  it('accepts public host and returns the validated IP to pin', async () => {
    const r = await resolveSafe('https://example.com/page', pub); expect(r.address).toBe('93.184.216.34');
  });
  it('strips scripts and tags', () => expect(htmlToText('<p>Hi</p><script>evil()</script> <b>there</b>')).toBe('Hi there'));
});
describe('upload validation', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  it('accepts a real PNG and ignores client filename for storage', () => { const v = validateUpload(png, '../../x.png', 'image/png'); expect(v.storageName).toMatch(/^[0-9a-f-]+\.png$/); });
  it('rejects disguised executables and mismatches', () => {
    expect(() => validateUpload(Buffer.from('MZ\x90\x00'), 'a.png', 'image/png')).toThrow('does not match');
    expect(() => validateUpload(png, 'a.exe', 'image/png')).toThrow('Extension');
    expect(() => validateUpload(png, 'a.svg', 'image/svg+xml')).toThrow('not allowed');
    expect(() => validateUpload(Buffer.alloc(6 * 1024 * 1024, 0x89), 'a.png', 'image/png')).toThrow('size');
    expect(() => validateUpload(Buffer.alloc(0), 'a.png', 'image/png')).toThrow('size');
  });
  it('accepts PDF magic', () => expect(validateUpload(Buffer.from('%PDF-1.7 x'), 'a.pdf', 'application/pdf').ext).toBe('pdf'));
});
describe('storage', () => {
  it('blocks path traversal', async () => { const s = new LocalStorage('/tmp/bc-test-store'); await expect(s.put('../escape.txt', Buffer.from('x'))).rejects.toThrow('Invalid storage key'); });
});
describe('readiness', () => {
  it('counts only approved facts', () => {
    const r = assessReadiness([{ category: 'PRODUCT', status: 'PROPOSED' }, { category: 'AUDIENCE', status: 'APPROVED' }, { category: 'BENEFIT', status: 'REJECTED' }]);
    expect(r.ready).toBe(false); expect(r.pendingReview).toBe(1); expect(r.missing).toContain('PRODUCT'); expect(r.missing).not.toContain('AUDIENCE');
  });
  it('is ready when all essentials approved', () => {
    const f = ['COMPANY_OVERVIEW', 'PRODUCT', 'AUDIENCE', 'BENEFIT', 'CALL_TO_ACTION'].map(c => ({ category: c as any, status: 'APPROVED' as const }));
    expect(assessReadiness(f).ready).toBe(true);
  });
});
describe('roles', () => { it('viewer cannot edit', () => { expect(hasRole('VIEWER', 'EDITOR')).toBe(false); expect(hasRole('OWNER', 'EDITOR')).toBe(true); expect(hasRole(undefined, 'VIEWER')).toBe(false); }); });

describe('BrandsService tenant scoping (mocked DB)', () => {
  let svc: BrandsService; const storage = { put: vi.fn(), get: vi.fn(), delete: vi.fn() };
  beforeEach(() => { vi.clearAllMocks(); svc = new BrandsService(storage as any);
    for (const k of Object.keys(db)) for (const m of ['findFirst', 'findMany', 'create', 'update']) db[k][m] = vi.fn(); });
  it("another org's brand looks like 'not found'", async () => {
    db.brandProfile.findFirst.mockResolvedValue(null);
    await expect(svc.get('orgB', 'brand-of-orgA')).rejects.toThrow('Brand not found');
    expect(db.brandProfile.findFirst.mock.calls[0][0].where).toMatchObject({ id: 'brand-of-orgA', orgId: 'orgB' });
  });
  it('cannot add a product or fact to another org\'s brand', async () => {
    db.brandProfile.findFirst.mockResolvedValue(null);
    await expect(svc.addProduct('orgB', 'x', { name: 'P' })).rejects.toThrow('not found');
    await expect(svc.addFact('orgB', 'x', { category: 'PRODUCT', statement: 's' })).rejects.toThrow('not found');
    expect(db.product.create).not.toHaveBeenCalled(); expect(db.knowledgeFact.create).not.toHaveBeenCalled();
  });
  it('fact update is org-scoped', async () => {
    db.knowledgeFact.findFirst.mockResolvedValue(null);
    await expect(svc.updateFact('orgB', 'f1', { status: 'APPROVED' })).rejects.toThrow('Fact not found');
    expect(db.knowledgeFact.findFirst.mock.calls[0][0].where).toEqual({ id: 'f1', orgId: 'orgB' });
  });
  it('project cannot reference a product outside its brand/org', async () => {
    db.brandProfile.findFirst.mockResolvedValue({ id: 'b' }); db.product.findFirst.mockResolvedValue(null);
    const u = '11111111-1111-4111-8111-111111111111';
    await expect(svc.createProject('o', { brandId: u, productId: u, name: 'n', objective: 'o', audience: 'a', market: 'm', language: 'en' })).rejects.toThrow('Product not found');
  });
  it('upload rejects bad files before touching storage', async () => {
    db.brandProfile.findFirst.mockResolvedValue({ id: 'b' });
    await expect(svc.upload('o', 'u', 'b', { buffer: Buffer.from('MZ'), originalname: 'a.png', mimetype: 'image/png' })).rejects.toThrow();
    expect(storage.put).not.toHaveBeenCalled();
  });
  it('upload stores under the org prefix', async () => {
    db.brandProfile.findFirst.mockResolvedValue({ id: 'b' }); db.mediaAsset.create.mockResolvedValue({ id: 'm' });
    await svc.upload('orgA', 'u', 'b', { buffer: Buffer.from('%PDF-1.4 x'), originalname: 'c.pdf', mimetype: 'application/pdf' });
    expect(storage.put.mock.calls[0][0]).toMatch(/^orgA\//);
  });
});
