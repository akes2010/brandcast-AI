import { Injectable, Inject, UnauthorizedException, ConflictException } from '@nestjs/common';
import { Mailer, MAILER } from '../mail/mailer';
import { z } from 'zod';
import { prisma } from '../prisma';
import { hashPassword, verifyPassword, newToken, sha256 } from '../common/security';
import { registerSchema, loginSchema } from '../common/validation';

const ttlMs = () => Number(process.env.SESSION_TTL_HOURS ?? 168) * 3600_000;

@Injectable()
export class AuthService {
  constructor(@Inject(MAILER) private mailer: Mailer) {}
  private appUrl = () => process.env.APP_URL ?? 'http://localhost:3000';
  async register(input: unknown) {
    const d = registerSchema.parse(input);
    if (await prisma.user.findUnique({ where: { email: d.email } })) throw new ConflictException('Email already registered');
    const passwordHash = await hashPassword(d.password);
    const verifyToken = newToken();
    const user = await prisma.$transaction(async tx => {
      const u = await tx.user.create({ data: { email: d.email, name: d.name, passwordHash } });
      const org = await tx.organisation.create({ data: { name: d.orgName } });
      await tx.membership.create({ data: { userId: u.id, orgId: org.id, role: 'OWNER' } });
      await tx.oneTimeToken.create({ data: { userId: u.id, purpose: 'EMAIL_VERIFY', tokenHash: sha256(verifyToken), expiresAt: new Date(Date.now() + 86400_000) } });
      await tx.auditLog.create({ data: { actorId: u.id, orgId: org.id, action: 'user.register' } });
      return u;
    });
    await this.mailer.send(d.email, 'Verify your BrandCast email', `Verify: ${this.appUrl()}/verify?token=${verifyToken}`);
    return { id: user.id, email: user.email };
  }

  async login(input: unknown, userAgent?: string) {
    const d = loginSchema.parse(input);
    const user = await prisma.user.findUnique({ where: { email: d.email } });
    // One error for unknown user / wrong password: no account enumeration
    if (!user || user.deletedAt || !(await verifyPassword(user.passwordHash, d.password))) throw new UnauthorizedException('Invalid credentials');
    if (!user.emailVerified) throw new UnauthorizedException('Email not verified');
    const token = newToken();
    await prisma.session.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs()), userAgent } });
    return { token, maxAgeMs: ttlMs() };
  }

  async verifyEmail(token: string) {
    const t = await prisma.oneTimeToken.findUnique({ where: { tokenHash: sha256(token ?? '') } });
    if (!t || t.usedAt || t.purpose !== 'EMAIL_VERIFY' || t.expiresAt < new Date()) throw new UnauthorizedException('Invalid or expired token');
    await prisma.$transaction([
      prisma.oneTimeToken.update({ where: { id: t.id }, data: { usedAt: new Date() } }),
      prisma.user.update({ where: { id: t.userId }, data: { emailVerified: true } }),
    ]);
  }

  async userFromSession(token?: string) {
    if (!token) return null;
    const s = await prisma.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { include: { memberships: true } } } });
    return s && s.expiresAt > new Date() && !s.user.deletedAt ? s.user : null;
  }
  logout(token: string) { return prisma.session.deleteMany({ where: { tokenHash: sha256(token) } }); }

  /** Always resolves the same way so callers cannot learn which emails exist. */
  async requestReset(email: unknown) {
    const e = z.string().email().transform(x => x.toLowerCase()).parse(email);
    const user = await prisma.user.findUnique({ where: { email: e } });
    if (!user || user.deletedAt) return;
    const token = newToken();
    await prisma.oneTimeToken.create({ data: { userId: user.id, purpose: 'PASSWORD_RESET', tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000) } });
    await this.mailer.send(e, 'Reset your BrandCast password', `Reset (valid 1 hour): ${this.appUrl()}/reset?token=${token}`);
  }

  async resetPassword(token: string, password: unknown) {
    const pw = z.string().min(10).max(128).parse(password);
    const t = await prisma.oneTimeToken.findUnique({ where: { tokenHash: sha256(token ?? '') } });
    if (!t || t.usedAt || t.purpose !== 'PASSWORD_RESET' || t.expiresAt < new Date()) throw new UnauthorizedException('Invalid or expired token');
    const passwordHash = await hashPassword(pw);
    await prisma.$transaction([
      prisma.oneTimeToken.update({ where: { id: t.id }, data: { usedAt: new Date() } }),
      prisma.user.update({ where: { id: t.userId }, data: { passwordHash } }),
      prisma.session.deleteMany({ where: { userId: t.userId } }), // revoke all sessions
      prisma.auditLog.create({ data: { actorId: t.userId, action: 'user.password_reset' } }),
    ]);
  }
}
