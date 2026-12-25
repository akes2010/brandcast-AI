import { Injectable, Inject, Optional } from '@nestjs/common';
import { SettlementService } from '../credits/settlement.service';
import { prisma } from '../prisma';
import { Storage, STORAGE } from '../storage/storage';
import { AdapterRegistry } from './registry';
import { isTerminal, shouldRetry } from './state';
import type { NormalisedError, ProviderConnection } from '../providers/adapter';
import { decryptSecret } from '../common/security';

@Injectable()
export class JobRunner {
  pollIntervalMs = 2000; maxPolls = 150;
  sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
  constructor(@Inject(STORAGE) private storage: Storage, private registry: AdapterRegistry, @Optional() private settlement?: SettlementService) {}

  private async failOrRetry(jobId: string, attempts: number, max: number, e: NormalisedError): Promise<'done' | 'retry'> {
    if (shouldRetry(attempts, max, e.retryable)) { await prisma.generationJob.updateMany({ where: { id: jobId, state: 'RUNNING' }, data: { state: 'QUEUED', error: e.message, externalId: null } }); return 'retry'; }
    await prisma.generationJob.updateMany({ where: { id: jobId, state: 'RUNNING' }, data: { state: 'FAILED', error: e.message } }); return 'done';
  }
  private normalise(e: any): NormalisedError {
    const message = String(e?.message ?? e).slice(0, 300);
    const status = typeof e?.status === 'number' ? e.status : 0;
    if (status === 401 || status === 403) return { code: 'AUTH', message, retryable: false };
    if (status === 429) return { code: 'RATE_LIMIT', message, retryable: true };
    if (status === 413 || (status >= 400 && status < 500)) return { code: 'INVALID_INPUT', message, retryable: false };
    if (status === 0 || status >= 500) return { code: 'PROVIDER_DOWN', message, retryable: true };
    return { code: 'UNKNOWN', message, retryable: true };
  }
  private connection(p: any): ProviderConnection {
    let credential: string | null = null;
    if (p.encryptedCredential) {
      const k = process.env.SECRETS_ENCRYPTION_KEY;
      if (!k) throw new Error('SECRETS_ENCRYPTION_KEY is not configured');
      credential = decryptSecret(p.encryptedCredential, k);
    }
    return { baseUrl: p.baseUrl, authMethod: p.authMethod, authHeaderName: p.authHeaderName, credential };
  }
  async run(jobId: string): Promise<'done' | 'retry'> {
    const r = await this.runInner(jobId);
    if (r === 'done' && this.settlement) { const j = await prisma.generationJob.findUnique({ where: { id: jobId }, select: { reservationId: true } }).catch(() => null); await this.settlement.check((j as any)?.reservationId).catch(() => {}); }
    return r;
  }
  private async runInner(jobId: string): Promise<'done' | 'retry'> {
    const job = await prisma.generationJob.findUnique({ where: { id: jobId }, include: { model: { include: { provider: true } } } });
    if (!job || isTerminal(job.state as any)) return 'done';
    const adapter = this.registry.get(job.model.provider.adapterKey);
    if (!adapter) { await prisma.generationJob.updateMany({ where: { id: jobId, state: { in: ['QUEUED', 'RUNNING'] } }, data: { state: 'FAILED', error: 'No adapter installed for this provider' } }); return 'done'; }
    const claimed = await prisma.generationJob.updateMany({ where: { id: jobId, state: { in: ['QUEUED', 'RUNNING'] } }, data: { state: 'RUNNING', attempts: { increment: 1 } } });
    if (claimed.count === 0) return 'done';
    const attempts = job.attempts + 1;
    try {
      const conn = this.connection(job.model.provider);
      let ext = job.externalId;
      if (!ext) { ext = (await adapter.submit(job.request as any, conn)).externalId; await prisma.generationJob.update({ where: { id: jobId }, data: { externalId: ext } }); }
      for (let i = 0; i < this.maxPolls; i++) {
        const cur = await prisma.generationJob.findUnique({ where: { id: jobId }, select: { state: true } });
        if (cur?.state === 'CANCELLED') { await adapter.cancel(ext, conn).catch(() => {}); return 'done'; }
        const st = await adapter.status(ext, conn);
        if (st.state === 'SUCCEEDED') {
          const out = await adapter.fetchOutput(ext, conn); const key = `${job.orgId}/jobs/${job.id}.${out.ext}`; await this.storage.put(key, out.data); // overwrite is safe after a crash
          let asset: any;
          try { asset = await prisma.mediaAsset.create({ data: { orgId: job.orgId, storageKey: key, mime: out.mime, sizeBytes: out.data.length, originalName: `scene-${job.sceneIndex}-${job.capability.toLowerCase()}.${out.ext}`, createdBy: job.createdBy } }); }
          catch (e: any) { if (e?.code !== 'P2002') throw e; asset = await prisma.mediaAsset.findFirst({ where: { orgId: job.orgId, storageKey: key } }); if (!asset) throw e; }
          await prisma.generationJob.updateMany({ where: { id: jobId, state: 'RUNNING' }, data: { state: 'SUCCEEDED', outputAssetId: asset.id, error: null } }); return 'done';
        }
        if (st.state === 'FAILED') return this.failOrRetry(jobId, attempts, job.maxAttempts, st.error ?? { code: 'UNKNOWN', message: 'Provider reported failure', retryable: false });
        if (st.state === 'CANCELLED') { await prisma.generationJob.updateMany({ where: { id: jobId, state: 'RUNNING' }, data: { state: 'CANCELLED' } }); return 'done'; }
        await this.sleep(this.pollIntervalMs);
      }
      return this.failOrRetry(jobId, attempts, job.maxAttempts, { code: 'PROVIDER_DOWN', message: 'Timed out waiting for the provider', retryable: true });
    } catch (e: any) { return this.failOrRetry(jobId, attempts, job.maxAttempts, this.normalise(e)); }
  }
}
