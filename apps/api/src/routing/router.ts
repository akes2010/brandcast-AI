export interface Cand {
  modelId: string; providerId: string; providerName: string; modelKey: string; capability: string; modes: string[]; languages: string[]; maxDurationSec: number; aspectRatios: string[];
  referenceImages: boolean; audio: boolean; lipSync: boolean; pricingUnit: 'PER_SECOND' | 'PER_VIDEO' | 'PER_MINUTE' | 'PER_1K_CHARS'; unitCostMicroUsd: number;
  pricingVerified: boolean; quality: number; avgLatencySec?: number | null; providerEnabled: boolean; modelEnabled: boolean; health: 'UNKNOWN' | 'UP' | 'DOWN';
}
export interface Req { tier: 'ECONOMY' | 'STANDARD' | 'PREMIUM'; capability: string; mode: string; durationSec: number; aspectRatio?: string; language?: string; needsReference?: boolean; chars?: number; budgetMicroUsd?: number }
export interface Tier { minQuality: number; maxCostPerJobMicroUsd?: number | null }
export interface Pricing { targetMarginBps: number; overheadMicroUsd: number; minPriceMicroUsd: number }
export interface Option { modelId: string; provider: string; model: string; quality: number; segments: number; costMicroUsd: number; priceMicroUsd: number | null; limitations: string[]; meetsTier: boolean }
export interface Routing { chosen: Option | null; alternatives: Option[]; excluded: { provider: string; model: string; reason: string }[]; withinBudget: boolean; message?: string }

/** Customer price = (cost + overhead) / (1 - margin), integer maths, rounded up, with a floor. Returns null when pricing isn't configured. */
export function priceFor(costMicroUsd: number, p: Pricing | null): number | null {
  if (!p) return null;
  if (!Number.isInteger(p.targetMarginBps) || p.targetMarginBps < 0 || p.targetMarginBps >= 10000) throw new Error('Invalid margin');
  const raw = Math.ceil(((costMicroUsd + p.overheadMicroUsd) * 10000) / (10000 - p.targetMarginBps));
  return Math.max(raw, p.minPriceMicroUsd);
}
export function costFor(c: Cand, r: Req): { cost: number; segments: number } {
  const segments = Math.max(1, Math.ceil(r.durationSec / c.maxDurationSec));
  switch (c.pricingUnit) {
    case 'PER_SECOND': return { cost: c.unitCostMicroUsd * r.durationSec, segments };
    case 'PER_VIDEO': return { cost: c.unitCostMicroUsd * segments, segments };
    case 'PER_MINUTE': return { cost: c.unitCostMicroUsd * Math.ceil(r.durationSec / 60), segments };
    case 'PER_1K_CHARS': return { cost: Math.ceil(c.unitCostMicroUsd * ((r.chars ?? 0) / 1000)), segments: 1 };
  }
}
function whyExcluded(c: Cand, r: Req): string | null {
  if (!c.providerEnabled) return 'Provider disabled'; if (!c.modelEnabled) return 'Model disabled'; if (c.health === 'DOWN') return 'Provider currently unavailable';
  if (!c.pricingVerified) return 'Pricing not verified by an administrator';
  if (c.capability !== r.capability) return 'Different capability'; if (!c.modes.includes(r.mode)) return `Mode ${r.mode} not supported`;
  if (r.aspectRatio && !c.aspectRatios.includes(r.aspectRatio)) return `Aspect ratio ${r.aspectRatio} not supported`;
  if (r.language && !c.languages.includes(r.language)) return c.languages.length ? `Language ${r.language} not supported` : 'Language support not configured';
  if (r.needsReference && !c.referenceImages) return 'No reference-image support';
  return null;
}
/** Picks per tier, never silently upgrading: anything outside the tier or budget is shown as an alternative the customer must choose. */
export function route(cands: Cand[], r: Req, tier: Tier, pricing: Pricing | null): Routing {
  const excluded: Routing['excluded'] = []; const options: Option[] = [];
  for (const c of cands) {
    const why = whyExcluded(c, r); if (why) { if (why !== 'Different capability') excluded.push({ provider: c.providerName, model: c.modelKey, reason: why }); continue; }
    const { cost, segments } = costFor(c, r); const lim: string[] = [];
    if (segments > 1) lim.push(`Needs ${segments} separately generated segments that are assembled afterwards`);
    if (c.capability === 'AVATAR' || r.needsReference) lim.push('Identity consistency across shots is not guaranteed');
    if (c.avgLatencySec) lim.push(`Typical generation time about ${c.avgLatencySec}s per job`);
    options.push({ modelId: c.modelId, provider: c.providerName, model: c.modelKey, quality: c.quality, segments, costMicroUsd: cost, priceMicroUsd: priceFor(cost, pricing),
      limitations: lim, meetsTier: c.quality >= tier.minQuality && (tier.maxCostPerJobMicroUsd == null || cost <= tier.maxCostPerJobMicroUsd) });
  }
  const inTier = options.filter(o => o.meetsTier);
  const sorter = r.tier === 'PREMIUM' ? (a: Option, b: Option) => b.quality - a.quality || a.costMicroUsd - b.costMicroUsd : (a: Option, b: Option) => a.costMicroUsd - b.costMicroUsd || b.quality - a.quality;
  const chosen = [...inTier].sort(sorter)[0] ?? null;
  const alternatives = options.filter(o => o !== chosen).sort((a, b) => a.costMicroUsd - b.costMicroUsd);
  const cost = chosen ? (chosen.priceMicroUsd ?? chosen.costMicroUsd) : 0;
  const withinBudget = !chosen || r.budgetMicroUsd == null || cost <= r.budgetMicroUsd;
  return { chosen, alternatives, excluded, withinBudget,
    message: !chosen ? (options.length ? `No engine meets the ${r.tier} tier for this request. The options below need your confirmation.` : 'No available engine supports this request.') : !withinBudget ? 'The chosen engine is above your budget. Nothing was changed automatically.' : undefined };
}
