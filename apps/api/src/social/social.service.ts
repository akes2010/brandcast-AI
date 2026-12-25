import { Injectable, Inject, OnModuleInit, NotFoundException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { z } from 'zod';
import { prisma } from '../prisma';
import { Storage, STORAGE } from '../storage/storage';
import { encryptSecret, decryptSecret } from '../common/security';
import { PLATFORMS, PlatformKey, cleanHashtags } from './platforms';
import { SocialAdapter, SocialError, Tokens } from './adapter';
import { YouTubeAdapter } from './youtube.adapter';

@Injectable() export class SocialAdapters { map = new Map<string, SocialAdapter>([['YOUTUBE', new YouTubeAdapter()]]); get(p: string) { return this.map.get(p); } }
const platformEnum = z.enum(Object.keys(PLATFORMS) as [PlatformKey, ...PlatformKey[]]);
const publishSchema = z.object({ renderJobId: z.string().uuid(), platform: platformEnum, connectionId: z.string().uuid().optional(), title: z.string().trim().min(1).max(100), description: z.string().max(5000).default(''),
  hashtags: z.array(z.string().max(60)).max(40).default([]), privacy: z.enum(['private', 'unlisted', 'public']).default('private'), scheduledAt: z.string().datetime().optional(), aiDisclosure: z.boolean().default(true) });
const AI_LINE = 'This video was created with AI.';
const key = () => { const k = process.env.SECRETS_ENCRYPTION_KEY; if (!k) throw new ServiceUnavailableException('Server encryption key is not configured'); return k; };
const redirectUri = () => process.env.SOCIAL_REDIRECT_URI ?? `${process.env.APP_URL ?? 'http://localhost:3000'}/dashboard/social`;

@Injectable()
export class SocialService implements OnModuleInit {
  constructor(@Inject(STORAGE) private storage: Storage, private adapters: SocialAdapters) {}
  onModuleInit() { const m = process.env.SOCIAL_SCHEDULER ?? 'api'; if (m === 'api' && process.env.NODE_ENV !== 'test') this.startScheduler(); }
  startScheduler(everyMs = 30_000) { return setInterval(() => this.processDue().catch(() => {}), everyMs); }

  platforms() { return Object.entries(PLATFORMS).map(([k, p]) => ({ key: k, label: p.label, directPublishBuilt: p.direct, configured: p.direct ? !!this.adapters.get(k)?.configured() : false, note: p.direct ? 'Direct publishing needs your platform credentials and the platform\'s approval for your app.' : 'Manual publishing package only in this release.' })); }
  private adapter(platform: string) { const a = this.adapters.get(platform); if (!a) throw new BadRequestException('Direct publishing is not available for this platform. Use the manual package.'); if (!a.configured()) throw new ServiceUnavailableException(`${platform} sign-in is not configured on this server`); return a; }

  async startConnect(orgId: string, userId: string, platform: string) {
    const p = platformEnum.parse(platform); const a = this.adapter(p);
    const state = randomBytes(32).toString('base64url'); const verifier = randomBytes(48).toString('base64url'); const challenge = createHash('sha256').update(verifier).digest('base64url');
    await prisma.oAuthState.create({ data: { state, orgId, userId, platform: p, codeVerifier: encryptSecret(verifier, key()), expiresAt: new Date(Date.now() + 10 * 60_000) } });
    return { url: a.authUrl({ state, challenge, redirectUri: redirectUri() }) };
  }
  /** State is bound to the user and org that started it, expires in 10 minutes, and works once. */
  async finishConnect(orgId: string, userId: string, state: string, code: string) {
    const row = await prisma.oAuthState.findUnique({ where: { state } });
    if (!row || row.orgId !== orgId || row.userId !== userId || row.expiresAt < new Date()) throw new BadRequestException('This sign-in link is invalid or expired. Start again.');
    const del = await prisma.oAuthState.deleteMany({ where: { state } }); if (del.count !== 1) throw new BadRequestException('This sign-in link was already used.');
    const a = this.adapter(row.platform);
    try {
      const r = await a.exchange(code, decryptSecret(row.codeVerifier, key()), redirectUri());
      const data = { accountName: r.accountName, encryptedAccess: encryptSecret(r.accessToken, key()), encryptedRefresh: r.refreshToken ? encryptSecret(r.refreshToken, key()) : null, expiresAt: r.expiresAt ?? null, scopes: r.scopes ?? null, status: 'ACTIVE' };
      const c = await prisma.socialConnection.upsert({ where: { orgId_platform_accountId: { orgId, platform: row.platform, accountId: r.accountId } }, update: data, create: { ...data, orgId, platform: row.platform, accountId: r.accountId, createdBy: userId } });
      await prisma.auditLog.create({ data: { actorId: userId, orgId, action: 'social.connect', target: c.id, meta: { platform: row.platform } } }); return this.pub(c);
    } catch (e) { if (e instanceof SocialError) throw new BadRequestException(e.message); throw e; }
  }
  private pub = (c: any) => ({ id: c.id, platform: c.platform, accountName: c.accountName, status: c.status, createdAt: c.createdAt });
  async connections(orgId: string) { return (await prisma.socialConnection.findMany({ where: { orgId } })).map(this.pub); }
  async disconnect(orgId: string, userId: string, id: string) {
    const c = await prisma.socialConnection.findFirst({ where: { id, orgId } }); if (!c) throw new NotFoundException('Connection not found');
    const a = this.adapters.get(c.platform);
    if (a && c.encryptedAccess) await a.revoke({ accessToken: decryptSecret(c.encryptedAccess, key()), refreshToken: c.encryptedRefresh ? decryptSecret(c.encryptedRefresh, key()) : undefined }).catch(() => {});
    await prisma.socialConnection.update({ where: { id }, data: { encryptedAccess: null, encryptedRefresh: null, expiresAt: null, status: 'REVOKED' } });
    await prisma.publishJob.updateMany({ where: { connectionId: id, state: 'SCHEDULED' }, data: { state: 'CANCELLED', error: 'Account disconnected' } });
    await prisma.auditLog.create({ data: { actorId: userId, orgId, action: 'social.disconnect', target: id } });
  }
  /** Refreshes shortly before expiry; a refresh the platform rejects marks the connection REVOKED. */
  private async fresh(c: any): Promise<Tokens> {
    if (c.status !== 'ACTIVE' || !c.encryptedAccess) throw new SocialError('AUTH', 'Account is disconnected. Reconnect it.', false);
    let t: Tokens = { accessToken: decryptSecret(c.encryptedAccess, key()), refreshToken: c.encryptedRefresh ? decryptSecret(c.encryptedRefresh, key()) : undefined, expiresAt: c.expiresAt ?? undefined };
    if (t.expiresAt && t.expiresAt.getTime() - Date.now() < 60_000) {
      if (!t.refreshToken) { await prisma.socialConnection.update({ where: { id: c.id }, data: { status: 'REVOKED' } }); throw new SocialError('AUTH', 'Sign-in expired. Reconnect the account.', false); }
      try { t = await this.adapter(c.platform).refresh(t.refreshToken); await prisma.socialConnection.update({ where: { id: c.id }, data: { encryptedAccess: encryptSecret(t.accessToken, key()), ...(t.refreshToken ? { encryptedRefresh: encryptSecret(t.refreshToken, key()) } : {}), expiresAt: t.expiresAt ?? null } }); }
      catch (e) { if (e instanceof SocialError && e.code === 'AUTH') await prisma.socialConnection.update({ where: { id: c.id }, data: { status: 'REVOKED' } }); throw e; }
    }
    return t;
  }

  async createPublish(orgId: string, userId: string, input: unknown) {
    const d = publishSchema.parse(input); const cfg = PLATFORMS[d.platform];
    const rj = await prisma.renderJob.findFirst({ where: { id: d.renderJobId, orgId, state: 'SUCCEEDED' } }); if (!rj?.videoAssetId) throw new NotFoundException('Finished export not found');
    if (d.title.length > cfg.titleMax) throw new BadRequestException(`Title is too long for ${cfg.label} (max ${cfg.titleMax})`);
    const tags = cleanHashtags(d.hashtags); const description = [d.description.trim(), tags.length ? tags.map(t => `#${t}`).join(' ') : '', d.aiDisclosure ? AI_LINE : ''].filter(Boolean).join('\n\n');
    if (description.length > cfg.descMax) throw new BadRequestException(`Caption is too long for ${cfg.label} (max ${cfg.descMax})`);
    let when: Date | null = null;
    if (d.scheduledAt) { when = new Date(d.scheduledAt); const dt = when.getTime() - Date.now(); if (dt < 2 * 60_000) throw new BadRequestException('Schedule at least 2 minutes ahead'); if (dt > 90 * 86_400_000) throw new BadRequestException('Schedule at most 90 days ahead'); }
    let conn: any = null;
    if (d.connectionId) { conn = await prisma.socialConnection.findFirst({ where: { id: d.connectionId, orgId, platform: d.platform } }); if (!conn) throw new NotFoundException('Connected account not found'); }
    const direct = cfg.direct && !!this.adapters.get(d.platform)?.configured() && conn?.status === 'ACTIVE';
    const job = await prisma.publishJob.create({ data: { orgId, renderJobId: rj.id, connectionId: direct ? conn.id : null, platform: d.platform, mode: direct ? 'DIRECT' : 'MANUAL', state: direct ? 'SCHEDULED' : 'READY_MANUAL',
      title: d.title, description, hashtags: tags, privacy: d.privacy, scheduledAt: direct ? (when ?? new Date()) : when, createdBy: userId } });
    if (direct && !when) setImmediate(() => this.processDue().catch(() => {}));
    return { id: job.id, mode: job.mode, state: job.state, note: direct ? undefined : 'No usable direct connection, so a manual publishing package was prepared.' };
  }
  list(orgId: string) { return prisma.publishJob.findMany({ where: { orgId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, platform: true, mode: true, state: true, title: true, scheduledAt: true, externalUrl: true, error: true, attempts: true, privacy: true } }); }
  async cancel(orgId: string, id: string) {
    const r = await prisma.publishJob.updateMany({ where: { id, orgId, state: 'SCHEDULED' }, data: { state: 'CANCELLED' } }); if (!r.count) throw new BadRequestException('Only scheduled posts that have not started can be cancelled'); return { ok: true };
  }
  async manualPackage(orgId: string, id: string) {
    const j = await prisma.publishJob.findFirst({ where: { id, orgId } }); if (!j) throw new NotFoundException('Not found');
    const rj = await prisma.renderJob.findFirst({ where: { id: j.renderJobId, orgId } });
    return { platform: j.platform, title: j.title, caption: j.description, hashtags: j.hashtags, suggestedTime: j.scheduledAt, assets: { video: rj?.videoAssetId, captions: rj?.captionAssetId, thumbnail: rj?.thumbAssetId }, note: 'Download the files, then post manually. Some platforms require you to label AI-generated media yourself.' };
  }

  /** Atomic claim per job, so several instances or repeated ticks publish a post at most once. */
  async processDue(now = new Date()) {
    const due = await prisma.publishJob.findMany({ where: { state: 'SCHEDULED', mode: 'DIRECT', scheduledAt: { lte: now } }, take: 10 });
    for (const j of due) { const c = await prisma.publishJob.updateMany({ where: { id: j.id, state: 'SCHEDULED' }, data: { state: 'PUBLISHING', attempts: { increment: 1 } } }); if (c.count === 1) await this.publishOne(j.id); }
  }
  private async publishOne(id: string) {
    const j: any = await prisma.publishJob.findUnique({ where: { id } }); if (!j) return;
    try {
      const conn = await prisma.socialConnection.findFirst({ where: { id: j.connectionId, orgId: j.orgId } }); if (!conn) throw new SocialError('AUTH', 'Connected account no longer exists', false);
      const t = await this.fresh(conn); const rj = await prisma.renderJob.findFirst({ where: { id: j.renderJobId, orgId: j.orgId } });
      if (!rj?.videoAssetId) throw new SocialError('INVALID', 'The rendered video file is missing', false);
      const asset = await prisma.mediaAsset.findFirst({ where: { id: rj.videoAssetId, orgId: j.orgId } });
      if (!asset) throw new SocialError('INVALID', 'The rendered video file is missing', false);
      const data = await this.storage.get(asset.storageKey);
      const r = await this.adapter(j.platform).publish(t, { data, mime: asset.mime, title: j.title, description: j.description, tags: j.hashtags, privacy: j.privacy });
      await prisma.publishJob.updateMany({ where: { id, state: 'PUBLISHING' }, data: { state: 'PUBLISHED', externalId: r.externalId, externalUrl: r.url, error: null } });
    } catch (e: any) {
      const err = e instanceof SocialError ? e : new SocialError('PLATFORM', String(e?.message ?? e).slice(0, 200), true);
      if (err.code === 'AUTH' && j.connectionId) await prisma.socialConnection.updateMany({ where: { id: j.connectionId }, data: { status: 'ERROR' } });
      if (err.retryable && j.attempts < 3) await prisma.publishJob.updateMany({ where: { id, state: 'PUBLISHING' }, data: { state: 'SCHEDULED', scheduledAt: new Date(Date.now() + 2 ** j.attempts * 60_000), error: err.message } });
      else await prisma.publishJob.updateMany({ where: { id, state: 'PUBLISHING' }, data: { state: 'FAILED', error: err.message } });
    }
  }
}
