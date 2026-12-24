import { Injectable, BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { prisma } from '../prisma';
import { route, Cand, Tier } from './router';

const reqSchema = z.object({ tier: z.enum(['ECONOMY', 'STANDARD', 'PREMIUM']), capability: z.enum(['VIDEO', 'SPEECH', 'AVATAR', 'LIPSYNC', 'BACKGROUND', 'EDIT']), mode: z.string().max(40),
  durationSec: z.number().int().min(1).max(3600), aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional(), language: z.string().max(20).optional(),
  needsReference: z.boolean().optional(), chars: z.number().int().min(0).max(500_000).optional(), budgetMicroUsd: z.number().int().min(0).optional() });

@Injectable()
export class EstimateService {
  async load() {
    const rows = await prisma.providerModel.findMany({ include: { provider: true } });
    return rows.map((m: any): Cand => ({ modelId: m.id, providerId: m.providerId, providerName: m.provider.name, modelKey: m.modelKey, capability: m.capability, modes: m.modes, languages: m.languages, maxDurationSec: m.maxDurationSec,
      aspectRatios: m.aspectRatios, referenceImages: m.referenceImages, audio: m.audio, lipSync: m.lipSync, pricingUnit: m.pricingUnit, unitCostMicroUsd: m.unitCostMicroUsd, pricingVerified: !!m.pricingVerifiedAt,
      quality: m.quality, avgLatencySec: m.avgLatencySec, providerEnabled: m.provider.enabled, modelEnabled: m.enabled, health: m.provider.healthStatus }));
  }
  async run(input: unknown, audience: 'admin' | 'customer') {
    const r = reqSchema.parse(input);
    const [tier, pc, cands] = await Promise.all([prisma.productionTier.findUnique({ where: { key: r.tier } }), prisma.pricingConfig.findUnique({ where: { id: 1 } }), this.load()]);
    if (!tier) throw new BadRequestException(`Tier ${r.tier} is not configured yet`);
    if (audience === 'customer' && !pc?.configured) throw new BadRequestException('Pricing is not configured yet, so cost estimates are unavailable');
    const out = route(cands, r, tier as Tier, pc?.configured ? pc : null);
    if (audience === 'admin') return out;
    const strip = (o: any) => o && { modelId: o.modelId, provider: o.provider, model: o.model, quality: o.quality, segments: o.segments, priceMicroUsd: o.priceMicroUsd, limitations: o.limitations, meetsTier: o.meetsTier };
    return { chosen: strip(out.chosen), alternatives: out.alternatives.map(strip), withinBudget: out.withinBudget, message: out.message, note: 'Estimate only. Final charge depends on actual provider consumption.' };
  }
}
