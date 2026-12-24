import { describe, it, expect, vi, beforeEach } from 'vitest';
const db: any = vi.hoisted(() => ({ user: {}, session: {}, oneTimeToken: {}, organisation: {}, membership: {}, auditLog: {}, $transaction: null }));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { AuthService } from '../src/auth/auth.service';
import { hashPassword } from '../src/common/security';
import { sha256 } from '../src/common/security';

const mailer = { send: vi.fn() };
let svc: AuthService;
beforeEach(() => {
  vi.clearAllMocks();
  svc = new AuthService(mailer as any);
  db.$transaction = async (arg: any) => (typeof arg === 'function' ? arg(db) : Promise.all(arg));
  for (const k of ['user', 'session', 'oneTimeToken', 'organisation', 'membership', 'auditLog'])
    for (const m of ['findUnique', 'create', 'update', 'deleteMany']) db[k][m] = vi.fn();
});

describe('AuthService (mocked DB)', () => {
  it('register creates user+org+owner membership and emails a token, never returning it', async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue({ id: 'u1', email: 'a@b.com' });
    db.organisation.create.mockResolvedValue({ id: 'o1' });
    const r = await svc.register({ email: 'A@b.com', password: '1234567890', name: 'A', orgName: 'Org' });
    expect(r).toEqual({ id: 'u1', email: 'a@b.com' });
    expect(db.membership.create).toHaveBeenCalledWith({ data: { userId: 'u1', orgId: 'o1', role: 'OWNER' } });
    expect(mailer.send).toHaveBeenCalledOnce();
    const stored = db.oneTimeToken.create.mock.calls[0][0].data.tokenHash;
    expect(mailer.send.mock.calls[0][2]).not.toContain(stored); // only the hash is stored
  });
  it('register rejects duplicate email', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'x' });
    await expect(svc.register({ email: 'a@b.com', password: '1234567890', name: 'A', orgName: 'O' })).rejects.toThrow('already');
  });
  it('login: wrong password and unknown user give identical error', async () => {
    const passwordHash = await hashPassword('rightpassword1');
    db.user.findUnique.mockResolvedValueOnce({ id: 'u', passwordHash, emailVerified: true });
    const e1 = await svc.login({ email: 'a@b.com', password: 'wrongpassword1' }).catch(e => e.message);
    db.user.findUnique.mockResolvedValueOnce(null);
    const e2 = await svc.login({ email: 'z@b.com', password: 'whatever12345' }).catch(e => e.message);
    expect(e1).toBe(e2);
  });
  it('login blocks unverified email, allows verified', async () => {
    const passwordHash = await hashPassword('rightpassword1');
    db.user.findUnique.mockResolvedValue({ id: 'u', passwordHash, emailVerified: false });
    await expect(svc.login({ email: 'a@b.com', password: 'rightpassword1' })).rejects.toThrow('not verified');
    db.user.findUnique.mockResolvedValue({ id: 'u', passwordHash, emailVerified: true });
    const r = await svc.login({ email: 'a@b.com', password: 'rightpassword1' });
    expect(db.session.create.mock.calls[0][0].data.tokenHash).toBe(sha256(r.token));
  });
  it('reset: unknown email sends nothing and does not throw', async () => {
    db.user.findUnique.mockResolvedValue(null);
    await expect(svc.requestReset('nobody@x.com')).resolves.toBeUndefined();
    expect(mailer.send).not.toHaveBeenCalled();
  });
  it('reset: expired or used tokens are rejected; valid one revokes sessions', async () => {
    db.oneTimeToken.findUnique.mockResolvedValue({ id: 't', userId: 'u', purpose: 'PASSWORD_RESET', usedAt: null, expiresAt: new Date(Date.now() - 1000) });
    await expect(svc.resetPassword('tok', 'newpassword123')).rejects.toThrow('Invalid');
    db.oneTimeToken.findUnique.mockResolvedValue({ id: 't', userId: 'u', purpose: 'PASSWORD_RESET', usedAt: new Date(), expiresAt: new Date(Date.now() + 9999) });
    await expect(svc.resetPassword('tok', 'newpassword123')).rejects.toThrow('Invalid');
    db.oneTimeToken.findUnique.mockResolvedValue({ id: 't', userId: 'u', purpose: 'PASSWORD_RESET', usedAt: null, expiresAt: new Date(Date.now() + 9999) });
    await svc.resetPassword('tok', 'newpassword123');
    expect(db.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u' } });
  });
  it('verify token of wrong purpose is rejected', async () => {
    db.oneTimeToken.findUnique.mockResolvedValue({ id: 't', userId: 'u', purpose: 'PASSWORD_RESET', usedAt: null, expiresAt: new Date(Date.now() + 9999) });
    await expect(svc.verifyEmail('tok')).rejects.toThrow('Invalid');
  });
});
