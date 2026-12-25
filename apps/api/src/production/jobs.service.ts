import { Injectable, Inject, NotFoundException, BadRequestException, ConflictException, HttpException, OnApplicationBootstrap } from '@nestjs/common';
import { CreditsService, InsufficientCredits } from '../credits/credits.service';
import { SettlementService } from '../credits/settlement.service';
import { z } from 'zod';
import { prisma } from '../prisma';
import { EstimateService } from '../routing/estimate.service';
import { route } from '../routing/router';
import { planScenes } from './planner';
import { JobQueue, QUEUE } from './queue';
import type { Line } from '../scripts/validate';
import type { ScriptConfig } from '../scripts/formats';

const planSchema = z.object({ tier: z.enum(['ECONOMY', 'STANDARD', 'PREMIUM']), aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']) });
const submitSchema = planSchema.extend({ acceptedPriceMicroUsd: z.number().int().min(0) });
const MODE = { SPEECH: 'TTS', VIDEO: 'TEXT_TO_VIDEO' } as const;

@Injectable()
export class JobsService implements OnApplicationBootstrap {
  constructor(private est: EstimateService, @Inject(QUEUE) private queue: JobQueue, private credits: CreditsService, private settlement: SettlementService) {}
  /** Re-queues jobs left QUEUED or stale RUNNING by a restart. The runner claims jobs atomically, so extra instances are safe. */
  async onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const cutoff = new Date(Date.now() - 15 * 60_000);
      await prisma.generationJob.updateMany({ where: { state: 'RUNNING', updatedAt: { lt: cutoff } }, data: { state: 'QUEUED', error: 'Requeued after restart' } });
      const pending = await prisma.generationJob.findMany({ where: { state: 'QUEUED' }, select: { id: true }, orderBy: { createdAt: 'asc' }, take: 100 });
      for (const j of pending) await this.queue.enqueue(j.id);
    } catch { /* database or queue not ready yet */ }
  }

  private async approved(orgId: string, scriptId: string) {
    const s = await prisma.script.findFirst({ where: { id: scriptId, orgId } }); if (!s) throw new NotFoundException('Script not found');
    if (s.status !== 'APPROVED' || !s.approvedVersionId) throw new BadRequestException('Approve the script before producing video');
    const v = await prisma.scriptVersion.findFirst({ where: { id: s.approvedVersionId, scriptId, orgId } }); if (!v) throw new NotFoundException('Approved version missing');
    return { s, v };
  }
  /** Phase 5 scope: TEXT_TO_VIDEO scenes plus TTS speech. Presenter avatars, image-to-video and lip-sync are not wired into jobs yet. */
  async plan(orgId: string, scriptId: string, input: unknown) {
    const q = planSchema.parse(input); const { s, v } = await this.approved(orgId, scriptId); const cfg = s.config as ScriptConfig;
    const [tier, pc, cands] = await Promise.all([prisma.productionTier.findUnique({ where: { key: q.tier } }), prisma.pricingConfig.findUnique({ where: { id: 1 } }), this.est.load()]);
    if (!tier) throw new BadRequestException(`Tier ${q.tier} is not configured yet`);
    if (!pc?.configured) throw new BadRequestException('Pricing is not configured yet, so costs cannot be estimated');
    if (!(pc.creditValueMicroUsd > 0)) throw new BadRequestException('Credit value is not configured yet');
    const scenes = planScenes(v.lines as Line[]); const items: any[] = []; const problems: any[] = [];
    for (const sc of scenes) for (const cap of ['SPEECH', 'VIDEO'] as const) {
      const r = route(cands, { tier: q.tier, capability: cap, mode: MODE[cap], durationSec: sc.estSec, aspectRatio: cap === 'VIDEO' ? q.aspectRatio : undefined, language: cfg.language, chars: sc.chars }, tier, pc);
      if (!r.chosen || r.chosen.priceMicroUsd == null) problems.push({ scene: sc.index, capability: cap, message: r.message ?? 'No price available', alternatives: r.alternatives.map(a => ({ provider: a.provider, model: a.model, priceMicroUsd: a.priceMicroUsd })) });
      else items.push({ scene: sc, capability: cap, chosen: r.chosen, credits: Math.max(1, Math.ceil(r.chosen.priceMicroUsd / pc.creditValueMicroUsd)), request: { capability: cap, mode: MODE[cap], model: r.chosen.model, durationSec: sc.estSec, aspectRatio: cap === 'VIDEO' ? q.aspectRatio : undefined, language: cfg.language, text: sc.text } });
    }
    const totalPriceMicroUsd = items.reduce((n, i) => n + i.chosen.priceMicroUsd, 0);
    const totalCredits = items.reduce((n, i) => n + i.credits, 0);
    return { versionId: v.id, scenes, items, problems, totalPriceMicroUsd, totalCredits };
  }
  /** Customer-safe view of a plan (no raw provider costs). */
  async estimate(orgId: string, scriptId: string, input: unknown) {
    const p = await this.plan(orgId, scriptId, input);
    const wallet = await this.credits.wallet(orgId);
    return { scenes: p.scenes.length, totalPriceMicroUsd: p.totalPriceMicroUsd, totalCredits: p.totalCredits, availableCredits: wallet.available, enoughCredits: wallet.available >= p.totalCredits, problems: p.problems,
      lines: p.items.map(i => ({ scene: i.scene.index, capability: i.capability, provider: i.chosen.provider, model: i.chosen.model, priceMicroUsd: i.chosen.priceMicroUsd, credits: i.credits, limitations: i.chosen.limitations })),
      note: 'Estimate only. Credits are held when you confirm and charged only for scenes that finish; failed or cancelled scenes are returned.' };
  }
  async submit(orgId: string, userId: string, scriptId: string, input: unknown) {
    const body = submitSchema.parse(input); const p = await this.plan(orgId, scriptId, body);
    if (p.problems.length) throw new BadRequestException({ message: 'Some scenes have no available engine. Nothing was started.', problems: p.problems });
    if (p.totalPriceMicroUsd !== body.acceptedPriceMicroUsd) throw new ConflictException({ message: 'The price changed since your estimate. Review and confirm again.', totalPriceMicroUsd: p.totalPriceMicroUsd });
    const existing = await prisma.generationJob.findMany({ where: { scriptVersionId: p.versionId, OR: p.items.map(it => ({ sceneIndex: it.scene.index, capability: it.capability })) }, select: { sceneIndex: true, capability: true } });
    const done = new Set(existing.map((j: any) => `${j.sceneIndex}:${j.capability}`));
    const missing = p.items.filter(it => !done.has(`${it.scene.index}:${it.capability}`));
    if (!missing.length) return { started: 0, totalPriceMicroUsd: p.totalPriceMicroUsd, creditsHeld: 0 };
    const missingCredits = missing.reduce((n, it) => n + it.credits, 0);
    let res; try { res = await this.credits.reserve(orgId, missingCredits, `submit:${p.versionId}:${body.tier}:${body.aspectRatio}`, userId); }
    catch (e) { if (e instanceof InsufficientCredits) throw new HttpException({ message: 'Not enough credits. Nothing was started.', needed: missingCredits }, 402); throw e; }
    const created: string[] = [];
    try {
    for (const it of missing) {
      const where = { scriptVersionId: p.versionId, sceneIndex: it.scene.index, capability: it.capability };
      if (await prisma.generationJob.findFirst({ where })) continue;   // idempotent: repeated submit does not duplicate work
      const model = await prisma.providerModel.findUnique({ where: { id: it.chosen.modelId }, include: { provider: true } });
      const job = await prisma.generationJob.create({ data: { orgId, scriptId, scriptVersionId: p.versionId, sceneIndex: it.scene.index, capability: it.capability, modelId: it.chosen.modelId, request: it.request,
        estimatedPriceMicroUsd: it.chosen.priceMicroUsd, estimatedCredits: it.credits, reservationId: res.id, isMock: model?.provider.adapterKey === 'mock', createdBy: userId } });
      created.push(job.id);
    }
    } catch (e) { await this.credits.release(res.id).catch(() => {}); throw e; }
    if (!created.length && !res.duplicate) await this.credits.release(res.id);
    for (const id of created) await this.queue.enqueue(id);
    return { started: created.length, totalPriceMicroUsd: p.totalPriceMicroUsd, creditsHeld: res.duplicate ? 0 : missingCredits };
  }
  list(orgId: string, scriptId: string) {
    return prisma.generationJob.findMany({ where: { orgId, scriptId }, orderBy: [{ sceneIndex: 'asc' }, { capability: 'asc' }], select: { id: true, sceneIndex: true, capability: true, state: true, attempts: true, error: true, isMock: true, outputAssetId: true, estimatedPriceMicroUsd: true } });
  }
  async cancel(orgId: string, id: string) {
    const j: any = await prisma.generationJob.findFirst({ where: { id, orgId }, select: { reservationId: true } });
    const r = await prisma.generationJob.updateMany({ where: { id, orgId, state: { in: ['QUEUED', 'RUNNING'] } }, data: { state: 'CANCELLED' } });
    if (r.count === 0) throw new ConflictException('Job not found or already finished');
    await this.settlement.check(j?.reservationId).catch(() => {}); return { ok: true };
  }
}
