import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, encryptSecret, decryptSecret, maskSecret, sha256 } from '../src/common/security';
import { resolveRole } from '../src/tenancy/policy';
import { registerSchema } from '../src/common/validation';
import { randomBytes } from 'crypto';

describe('passwords', () => {
  it('hashes and verifies', async () => {
    const h = await hashPassword('correct horse battery');
    expect(h).not.toContain('correct');
    expect(await verifyPassword(h, 'correct horse battery')).toBe(true);
    expect(await verifyPassword(h, 'wrong')).toBe(false);
  });
});
describe('secrets', () => {
  const key = randomBytes(32).toString('base64');
  it('round-trips and masks', () => {
    const blob = encryptSecret('sk_live_abcd1234', key);
    expect(blob).not.toContain('sk_live');
    expect(decryptSecret(blob, key)).toBe('sk_live_abcd1234');
    expect(maskSecret('sk_live_abcd1234')).toBe('••••••••1234');
  });
  it('detects tampering', () => {
    const blob = encryptSecret('x', key).split('.'); blob[2] = Buffer.from('zz').toString('base64url');
    expect(() => decryptSecret(blob.join('.'), key)).toThrow();
  });
  it('rejects bad key length', () => expect(() => encryptSecret('x', 'c2hvcnQ=')).toThrow());
  it('hashes tokens deterministically', () => expect(sha256('a')).toBe(sha256('a')));
});
describe('tenant policy', () => {
  const m = [{ orgId: 'A', role: 'EDITOR' as const }];
  it('allows own org', () => expect(resolveRole(m, 'A')).toBe('EDITOR'));
  it('blocks other org', () => expect(() => resolveRole(m, 'B')).toThrow('FORBIDDEN_TENANT'));
  it('enforces min role', () => expect(() => resolveRole(m, 'A', 'ADMIN')).toThrow('FORBIDDEN_ROLE'));
  it('super admin bypasses', () => expect(resolveRole([], 'B', 'OWNER', true)).toBe('SUPER_ADMIN'));
});
describe('validation', () => {
  it('lowercases email and rejects short passwords', () => {
    expect(registerSchema.parse({ email: 'A@B.com', password: '1234567890', name: 'n', orgName: 'o' }).email).toBe('a@b.com');
    expect(() => registerSchema.parse({ email: 'a@b.com', password: 'short', name: 'n', orgName: 'o' })).toThrow();
  });
});
