import { Injectable, Inject, NotFoundException, BadRequestException, OnApplicationBootstrap } from '@nestjs/common';
import { z } from 'zod';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { prisma } from '../prisma';
import { Storage, STORAGE } from '../storage/storage';
import { PRESETS, QUALITIES, PresetKey, Quality } from './presets';
import { buildCues, toSrt } from './captions';
import { proposeClips } from './clips';
import { buildRenderArgs, probe, run, thumbArgs, RenderError } from './ffmpeg';
import type { Line } from '../scripts/validate';

const renderSchema = z.object({ preset: z.enum(Object.keys(PRESETS) as [PresetKey, ...PresetKey[]]), quality: z.enum(Object.keys(QUALITIES) as [Quality, ...Quality[]]).default('low'),
  lineStart: z.number().int().min(0).optional(), lineEnd: z.number().int().min(0).optional(), brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), logoAssetId: z.string().uuid().optional() });
const clipSchema = z.object({ durationSec: z.number().int().min(15).max(300), count: z.number().int().min(1).max(8).default(3) });
let active = 0; const MAX_ACTIVE = 2;

@Injectable()
export class RenderService implements OnApplicationBootstrap {
  timeoutMs = 300_000; runInline = false;   // tests set runInline to await completion
  constructor(@Inject(STORAGE) private storage: Storage) {}
  /** Re-queues work left behind by a restart. A conditional claim in execute() keeps double runs safe. */
  async onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const cutoff = new Date(Date.now() - Math.max(this.timeoutMs, 60_000) * 3);
      await prisma.renderJob.updateMany({ where: { state: 'RUNNING', updatedAt: { lt: cutoff } }, data: { state: 'QUEUED', error: 'Requeued after restart' } });
      const pending = await prisma.renderJob.findMany({ where: { state: 'QUEUED' }, select: { id: true }, orderBy: { createdAt: 'asc' }, take: 50 });
      for (const j of pending) this.execute(j.id).catch(() => {});
    } catch { /* database not ready yet; jobs stay queued */ }
  }

  private async approved(orgId: string, scriptId: string) {
    const s = await prisma.script.findFirst({ where: { id: scriptId, orgId } }); if (!s) throw new NotFoundException('Script not found');
    if (s.status !== 'APPROVED' || !s.approvedVersionId) throw new BadRequestException('Approve the script first');
    const v = await prisma.scriptVersion.findFirst({ where: { id: s.approvedVersionId, scriptId, orgId } }); if (!v) throw new NotFoundException('Approved version missing');
    return { s, v, lines: v.lines as Line[] };
  }
  async propose(orgId: string, scriptId: string, input: unknown) {
    const q = clipSchema.parse(input); const { lines } = await this.approved(orgId, scriptId);
    return { note: 'Candidates are chosen by simple rules from whole lines of your approved script. Review each one.', clips: proposeClips(lines, q.durationSec, q.count) };
  }
  async create(orgId: string, userId: string, scriptId: string, input: unknown) {
    const d = renderSchema.parse(input); const { v, lines } = await this.approved(orgId, scriptId);
    const a = d.lineStart ?? 0, b = d.lineEnd ?? lines.length - 1;
    if (a > b || b >= lines.length) throw new BadRequestException('Invalid line range');
    if (d.logoAssetId) { const l = await prisma.mediaAsset.findFirst({ where: { id: d.logoAssetId, orgId } }); if (!l || !/^image\/(png|jpeg)$/.test(l.mime)) throw new BadRequestException('Logo must be a PNG or JPEG in your library'); }
    const job = await prisma.renderJob.create({ data: { orgId, scriptId, scriptVersionId: v.id, preset: d.preset, quality: d.quality, lineStart: a, lineEnd: b, brandColor: d.brandColor ?? null, logoAssetId: d.logoAssetId ?? null, createdBy: userId } });
    const go = () => this.execute(job.id).catch(() => {});
    if (this.runInline) await go(); else setImmediate(go);   // in-process async; a durable render queue is not built yet
    return { id: job.id, state: 'QUEUED' };
  }
  list(orgId: string, scriptId: string) { return prisma.renderJob.findMany({ where: { orgId, scriptId }, orderBy: { createdAt: 'desc' } }); }

  async execute(jobId: string) {
    const job = await prisma.renderJob.findUnique({ where: { id: jobId } }); if (!job) return;
    if (active >= MAX_ACTIVE) { const t = setTimeout(() => this.execute(jobId).catch(() => {}), 3000); if (typeof t.unref === 'function') t.unref(); return; }
    const claimed = await prisma.renderJob.updateMany({ where: { id: jobId, state: 'QUEUED' }, data: { state: 'RUNNING' } }); if (!claimed.count) return;
    active++; const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bc-render-'));
    try {
      const ver = await prisma.scriptVersion.findFirst({ where: { id: job.scriptVersionId, orgId: job.orgId } }); const lines = (ver!.lines as Line[]).slice(job.lineStart, job.lineEnd + 1);
      const { cues, totalSec } = buildCues(lines); await fs.writeFile(path.join(dir, 'captions.srt'), toSrt(cues), 'utf8');
      let logoFile: string | undefined;
      if (job.logoAssetId) { const l = await prisma.mediaAsset.findFirst({ where: { id: job.logoAssetId, orgId: job.orgId } }); if (l) { logoFile = 'logo.img'; await fs.writeFile(path.join(dir, logoFile), await this.storage.get(l.storageKey)); } }
      const args = buildRenderArgs({ preset: job.preset as PresetKey, quality: job.quality as Quality, durationSec: totalSec, brandColor: job.brandColor ?? undefined, logoFile, subtitleFile: 'captions.srt', output: 'out.mp4' });
      await run('ffmpeg', args, { cwd: dir, timeoutMs: this.timeoutMs });
      const info = await probe('out.mp4', dir);   // validate the final file
      if (info.vcodec !== 'h264' || !info.hasAudio || Math.abs(info.duration - totalSec) > 1) throw new RenderError('Output failed validation');
      await run('ffmpeg', thumbArgs('out.mp4', 'thumb.jpg', Math.min(1, totalSec / 2)), { cwd: dir, timeoutMs: 30_000 });
      const put = async (file: string, mime: string, name: string) => { const data = await fs.readFile(path.join(dir, file)); const key = `${job.orgId}/renders/${job.id}-${file}`; await this.storage.put(key, data);
        try { return (await prisma.mediaAsset.create({ data: { orgId: job.orgId, storageKey: key, mime, sizeBytes: data.length, originalName: name, createdBy: job.createdBy } })).id; }
        catch (e: any) { if (e?.code !== 'P2002') throw e; const a = await prisma.mediaAsset.findFirst({ where: { orgId: job.orgId, storageKey: key } }); if (!a) throw e; return a.id; } };
      const [videoAssetId, captionAssetId, thumbAssetId] = [await put('out.mp4', 'video/mp4', `clip-${job.id.slice(0, 8)}.mp4`), await put('captions.srt', 'text/plain', `clip-${job.id.slice(0, 8)}.srt`), await put('thumb.jpg', 'image/jpeg', `clip-${job.id.slice(0, 8)}.jpg`)];
      await prisma.renderJob.update({ where: { id: jobId }, data: { state: 'SUCCEEDED', videoAssetId, captionAssetId, thumbAssetId, durationSec: info.duration } });
    } catch (e: any) { await prisma.renderJob.update({ where: { id: jobId }, data: { state: 'FAILED', error: String(e?.message ?? e).slice(0, 300) } }); }
    finally { active--; await fs.rm(dir, { recursive: true, force: true }); }
  }
  async download(orgId: string, assetId: string) {
    const a = await prisma.mediaAsset.findFirst({ where: { id: assetId, orgId } }); if (!a) throw new NotFoundException('File not found');
    return { asset: a, data: await this.storage.get(a.storageKey) };
  }
}
