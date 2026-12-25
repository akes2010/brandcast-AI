import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { z } from 'zod';
import { prisma } from '../prisma';
import { encryptSecret, decryptSecret } from '../common/security';
import { GenericHttpAdapter } from './http.adapter';
import { resolveSafe, UnsafeUrlError } from '../common/ssrf';

const keyB64 = () => { const k = process.env.SECRETS_ENCRYPTION_KEY; if (!k) throw new BadRequestException('SECRETS_ENCRYPTION_KEY is not configured on the server'); return k; };
const providerBase = z.object({ name: z.string().trim().min(1).max(80), adapterKey: z.enum(['generic-http', 'mock']).default('generic-http'), baseUrl: z.string().url().max(500).refine(u => u.startsWith('https://'), 'HTTPS required'),
  authMethod: z.enum(['BEARER', 'API_KEY_HEADER', 'BASIC', 'NONE']).default('BEARER'), authHeaderName: z.string().max(60).optional(), credential: z.string().min(1).max(2000).optional(),
  rateLimitPerMin: z.number().int().min(1).max(100000).optional(), notes: z.string().max(1000).optional(), enabled: z.boolean().optional() });
export const modelSchema = z.object({ modelKey: z.string().trim().min(1).max(120), capability: z.enum(['VIDEO', 'SPEECH', 'AVATAR', 'LIPSYNC', 'BACKGROUND', 'EDIT']),
  modes: z.array(z.string().max(40)).min(1).max(20), languages: z.array(z.string().max(20)).max(60).default([]), maxDurationSec: z.number().int().min(1).max(36000),
  aspectRatios: z.array(z.enum(['9:16', '16:9', '1:1', '4:5'])).default([]), referenceImages: z.boolean().default(false), audio: z.boolean().default(false), lipSync: z.boolean().default(false),
  pricingUnit: z.enum(['PER_SECOND', 'PER_VIDEO', 'PER_MINUTE', 'PER_1K_CHARS']), unitCostMicroUsd: z.number().int().min(0).max(2_000_000_000),
  quality: z.number().int().min(1).max(10).default(5), avgLatencySec: z.number().int().min(1).optional(), enabled: z.boolean().optional() });

/** The only shape the API ever returns for a provider: the credential is reduced to a mask. */
export const publicProvider = (p: any) => { const { encryptedCredential, credentialLast4, ...rest } = p; return { ...rest, credential: encryptedCredential ? '••••••••' + (credentialLast4 ?? '') : null }; };

@Injectable()
export class ProvidersService {
  validateUrl: (u: string) => Promise<unknown> = u => resolveSafe(u);   // overridable in tests
  private mockOk = () => process.env.ALLOW_MOCK_PROVIDER === 'true';
  private async checkUrl(u: string, adapterKey?: string) {
    if (adapterKey === 'mock') { if (!this.mockOk()) throw new BadRequestException('The mock provider is disabled on this server'); return; }
    try { await this.validateUrl(u); } catch (e) { if (e instanceof UnsafeUrlError) throw new BadRequestException(`Base URL rejected: ${e.message}`); throw e; } }
  private audit(actorId: string, action: string, target: string, meta?: object) { return prisma.auditLog.create({ data: { actorId, action, target, meta: meta as any } }); }

  async list() { return (await prisma.provider.findMany({ include: { models: true }, orderBy: { name: 'asc' } })).map(publicProvider); }
  async create(actor: string, input: unknown) {
    const d = providerBase.parse(input); await this.checkUrl(d.baseUrl, d.adapterKey);
    if (await prisma.provider.findUnique({ where: { name: d.name } })) throw new ConflictException('A provider with that name exists');
    const { credential, enabled, ...rest } = d;
    let p: any;
    try {
      p = await prisma.provider.create({ data: { ...rest, enabled: enabled ?? false, ...(credential ? { encryptedCredential: encryptSecret(credential, keyB64()), credentialLast4: credential.slice(-4) } : {}) } });
    } catch (e: any) { if (e?.code === 'P2002') throw new ConflictException('A provider with that name exists'); throw e; }
    await this.audit(actor, 'provider.create', p.id, { name: p.name }); return publicProvider(p);
  }
  async update(actor: string, id: string, input: unknown) {
    const d = providerBase.partial().parse(input); const cur = await prisma.provider.findUnique({ where: { id } }); if (!cur) throw new NotFoundException();
    if (d.baseUrl || d.adapterKey) await this.checkUrl(d.baseUrl ?? cur.baseUrl, d.adapterKey ?? cur.adapterKey);
    const { credential, ...rest } = d;
    const p = await prisma.provider.update({ where: { id }, data: { ...rest, ...(credential ? { encryptedCredential: encryptSecret(credential, keyB64()), credentialLast4: credential.slice(-4), healthStatus: 'UNKNOWN' } : {}) } });
    await this.audit(actor, 'provider.update', id, { fields: Object.keys(d).map(k => (k === 'credential' ? 'credential(replaced)' : k)) }); return publicProvider(p);
  }
  async clearCredential(actor: string, id: string) { await prisma.provider.update({ where: { id }, data: { encryptedCredential: null, credentialLast4: null, enabled: false } }); await this.audit(actor, 'provider.credential_delete', id); }
  async remove(actor: string, id: string) {
    if (!(await prisma.provider.findUnique({ where: { id } }))) throw new NotFoundException();
    try { await prisma.provider.delete({ where: { id } }); }
    catch (e: any) { if (e?.code === 'P2003') throw new ConflictException('This provider has models used by generation jobs. Disable it instead of deleting.'); throw e; }
    await this.audit(actor, 'provider.delete', id);
  }

  async addModel(actor: string, providerId: string, input: unknown) {
    if (!(await prisma.provider.findUnique({ where: { id: providerId } }))) throw new NotFoundException('Provider not found');
    let m: any;
    try { m = await prisma.providerModel.create({ data: { ...modelSchema.parse(input), providerId } }); }
    catch (e: any) { if (e?.code === 'P2002') throw new ConflictException('That model and capability already exist for this provider'); throw e; }
    await this.audit(actor, 'model.create', m.id, { modelKey: m.modelKey }); return m;
  }
  async updateModel(actor: string, id: string, input: unknown) {
    const d = modelSchema.partial().parse(input); const cur = await prisma.providerModel.findUnique({ where: { id } }); if (!cur) throw new NotFoundException();
    const priceChanged = (d.unitCostMicroUsd !== undefined && d.unitCostMicroUsd !== cur.unitCostMicroUsd) || (d.pricingUnit && d.pricingUnit !== cur.pricingUnit);
    const m = await prisma.providerModel.update({ where: { id }, data: { ...d, ...(priceChanged ? { pricingVerifiedAt: null } : {}) } });   // a price edit un-verifies the model
    await this.audit(actor, 'model.update', id, { priceChanged }); return m;
  }
  /** Admin attests they checked the figure against the provider's own price list. */
  async verifyPricing(actor: string, id: string) { const m = await prisma.providerModel.update({ where: { id }, data: { pricingVerifiedAt: new Date() } }); await this.audit(actor, 'model.pricing_verified', id, { unit: m.pricingUnit, microUsd: m.unitCostMicroUsd }); return m; }
  async removeModel(actor: string, id: string) {
    if (!(await prisma.providerModel.findUnique({ where: { id } }))) throw new NotFoundException();
    try { await prisma.providerModel.delete({ where: { id } }); }
    catch (e: any) { if (e?.code === 'P2003') throw new ConflictException('This model has generation jobs. Disable it instead of deleting.'); throw e; }
    await this.audit(actor, 'model.delete', id);
  }

  /** Reachability only: proves the host answers, NOT that credentials, models or capabilities work. */
  async healthCheck(actor: string, id: string) {
    const p = await prisma.provider.findUnique({ where: { id } }); if (!p) throw new NotFoundException();
    let status: 'UP' | 'DOWN' = 'DOWN';
    if (p.adapterKey === 'mock') { await prisma.provider.update({ where: { id }, data: { healthStatus: 'UP', lastHealthAt: new Date() } }); return { status: 'UP' as const, note: 'Mock provider (demo only).' }; }
    try {
      await this.validateUrl(p.baseUrl);
      const credential = p.encryptedCredential ? decryptSecret(p.encryptedCredential, keyB64()) : null;
      const res = await new GenericHttpAdapter().health({ baseUrl: p.baseUrl, authMethod: p.authMethod as any, authHeaderName: p.authHeaderName, credential });
      status = res.ok ? 'UP' : 'DOWN';
    } catch { status = 'DOWN'; }
    await prisma.provider.update({ where: { id }, data: { healthStatus: status, lastHealthAt: new Date() } }); await this.audit(actor, 'provider.health_check', id, { status });
    return { status, note: 'Calls GET /health with the saved credential. Run a real job to prove the model and capability.' };
  }
}
