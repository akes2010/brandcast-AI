import { describe, it, expect, vi, beforeEach } from 'vitest';
import { execSync } from 'child_process';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
const db: any = vi.hoisted(() => ({ script: {}, scriptVersion: {}, mediaAsset: {}, renderJob: {} }));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { sizeFor, captionMarginV } from '../src/render/presets';
import { buildCues, toSrt } from '../src/render/captions';
import { proposeClips } from '../src/render/clips';
import { buildRenderArgs, probe, run, RenderError } from '../src/render/ffmpeg';
import { RenderService } from '../src/render/render.service';

const hasFfmpeg = (() => { try { execSync('ffmpeg -version', { stdio: 'ignore' }); return true; } catch { return false; } })();
const W = (n: number) => Array(n).fill('word').join(' ');
const L = (speaker: string, text: string) => ({ speaker, text });

describe('presets', () => {
  it('even dimensions, correct ratios, vertical safe area larger than landscape', () => {
    expect(sizeFor('VERTICAL_9_16', 'standard')).toEqual({ w: 1080, h: 1920 }); expect(sizeFor('VERTICAL_9_16', 'low')).toEqual({ w: 540, h: 960 }); expect(sizeFor('PORTRAIT_4_5', 'low')).toEqual({ w: 540, h: 676 });
    expect(captionMarginV('VERTICAL_9_16')).toBeGreaterThan(captionMarginV('LANDSCAPE_16_9'));
  });
});
describe('captions', () => {
  const lines = [L('Ada', 'Welcome to the show. ' + W(40)), L('Tunde', 'Thanks for having me.')];
  it('cues advance, never overlap, wrap to two rows, and label speakers when more than one', () => {
    const { cues, totalSec } = buildCues(lines); for (let i = 1; i < cues.length; i++) expect(cues[i].start).toBeGreaterThanOrEqual(cues[i - 1].end);
    expect(cues.every(c => c.text.split('\n').length <= 2 && c.text.split('\n').every(r => r.length <= 50))).toBe(true); expect(cues[0].text.startsWith('Ada:')).toBe(true); expect(totalSec).toBeGreaterThan(cues.at(-1)!.end);
  });
  it('writes valid SRT', () => { const srt = toSrt(buildCues([L('A', 'Hello there')]).cues); expect(srt).toMatch(/^1\n00:00:00,300 --> 00:00:0\d,\d{3}\nHello there\n/); });
  it('no speaker label for a solo presenter', () => expect(buildCues([L('A', 'Hi'), L('A', 'Again')]).cues[0].text).toBe('Hi'));
});
describe('clip proposals', () => {
  const lines = [L('Ada', 'What problem does your pump solve for farmers today?'), L('Tunde', 'It helps farmers save water and reduce diesel costs every single season. ' + W(10)), L('Ada', 'How does it work in practice on a small farm?'),
    L('Tunde', 'You connect it to a solar panel and it runs on its own all day. ' + W(8)), L('Ada', 'Where can people get one?'), L('Tunde', 'Call us today or visit our website to order yours. ' + W(8))];
  it('returns whole-line windows near the target without overlap', () => {
    const c = proposeClips(lines, 15, 3); expect(c.length).toBeGreaterThan(0);
    c.forEach(x => { expect(x.estSec).toBeGreaterThanOrEqual(15 * 0.85); expect(x.estSec).toBeLessThanOrEqual(15 * 1.15); expect(x.lineEnd).toBeGreaterThanOrEqual(x.lineStart); });
    for (let i = 1; i < c.length; i++) expect(c[i].lineStart).toBeGreaterThan(c[i - 1].lineEnd);
  });
  it('scores question openers and CTA endings; penalises answers cut from their question', () => {
    const all = proposeClips(lines, 15, 20); const q = all.find(x => x.lineStart === 0); const orphan = all.find(x => x.lineStart === 1);
    expect(q?.reasons).toContain('Opens with a question'); if (orphan) expect(orphan.reasons).toContain('Starts with an answer whose question is outside the clip');
  });
  it('returns nothing when no whole-line window fits', () => expect(proposeClips([L('A', W(200))], 15)).toEqual([]));
});
describe('ffmpeg argument safety', () => {
  const base = { preset: 'VERTICAL_9_16' as const, quality: 'low' as const, durationSec: 5, subtitleFile: 'captions.srt', output: 'out.mp4' };
  it('rejects bad colours and durations (no injection through options)', () => {
    expect(() => buildRenderArgs({ ...base, brandColor: "red;rm -rf /" })).toThrow(RenderError); expect(() => buildRenderArgs({ ...base, brandColor: '#12345' })).toThrow();
    expect(() => buildRenderArgs({ ...base, durationSec: 0 })).toThrow(); expect(() => buildRenderArgs({ ...base, preset: 'EVIL' as any })).toThrow();
  });
  it('is an argument array with no user text and sets safe-area margin', () => {
    const a = buildRenderArgs(base); expect(Array.isArray(a)).toBe(true); const fc = a[a.indexOf('-filter_complex') + 1]; expect(fc).toContain('MarginV=58'); expect(fc).toContain('subtitles=captions.srt'); expect(a).toContain('-nostdin');
  });
});

describe.skipIf(!hasFfmpeg)('REAL FFmpeg rendering', () => {
  it('title-card render: valid H.264/AAC mp4 at the preset size and duration', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bc-t-')); const { cues, totalSec } = buildCues([L('Ada', 'Hello and welcome.'), L('Tunde', 'Glad to be here.')]);
    await fs.writeFile(path.join(dir, 'captions.srt'), toSrt(cues)); await run('ffmpeg', buildRenderArgs({ preset: 'VERTICAL_9_16', quality: 'low', durationSec: totalSec, subtitleFile: 'captions.srt', output: 'out.mp4' }), { cwd: dir, timeoutMs: 60000 });
    const p = await probe('out.mp4', dir); expect(p).toMatchObject({ width: 540, height: 960, vcodec: 'h264', hasAudio: true }); expect(Math.abs(p.duration - totalSec)).toBeLessThan(0.6); await fs.rm(dir, { recursive: true, force: true });
  }, 90000);
  it('fits a landscape source into 9:16 without distortion and normalises audio', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bc-t-')); await fs.writeFile(path.join(dir, 'c.srt'), toSrt(buildCues([L('A', 'Caption')]).cues));
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=s=640x360:r=25:d=2', '-f', 'lavfi', '-i', 'sine=f=440:d=2', '-shortest', '-pix_fmt', 'yuv420p', 'src.mp4'], { cwd: dir, timeoutMs: 60000 });
    await run('ffmpeg', buildRenderArgs({ preset: 'VERTICAL_9_16', quality: 'low', durationSec: 2, inputVideo: 'src.mp4', inputHasAudio: true, subtitleFile: 'c.srt', output: 'out.mp4' }), { cwd: dir, timeoutMs: 60000 });
    const p = await probe('out.mp4', dir); expect(p).toMatchObject({ width: 540, height: 960, hasAudio: true }); await fs.rm(dir, { recursive: true, force: true });
  }, 90000);
  it('RenderService end to end (mocked DB, real ffmpeg): SUCCEEDED with video, captions and thumbnail stored under the org', async () => {
    const stored: Record<string, Buffer> = {}; const storage: any = { put: async (k: string, d: Buffer) => { stored[k] = d; }, get: vi.fn() };
    const job: any = { id: 'abcdef12-0000-4000-8000-000000000000', orgId: 'o', scriptId: 's', scriptVersionId: 'v1', preset: 'SQUARE_1_1', quality: 'low', lineStart: 0, lineEnd: 1, state: 'QUEUED', createdBy: 'u' };
    db.script.findFirst = vi.fn(async (a: any) => (a.where.orgId === 'o' ? { id: 's', status: 'APPROVED', approvedVersionId: 'v1' } : null));
    db.scriptVersion.findFirst = vi.fn(async () => ({ id: 'v1', lines: [L('Ada', 'Hello and welcome.'), L('Tunde', 'Glad to be here.')] }));
    db.renderJob.create = vi.fn(async () => job); db.renderJob.findUnique = vi.fn(async () => job);
    db.renderJob.updateMany = vi.fn(async (a: any) => (job.state === a.where.state ? (Object.assign(job, a.data), { count: 1 }) : { count: 0 })); db.renderJob.update = vi.fn(async (a: any) => Object.assign(job, a.data));
    let n = 0; db.mediaAsset.create = vi.fn(async () => ({ id: 'asset' + ++n }));
    const svc = new RenderService(storage); svc.runInline = true; await svc.create('o', 'u', 's', { preset: 'SQUARE_1_1', quality: 'low' });
    expect(job).toMatchObject({ state: 'SUCCEEDED', videoAssetId: 'asset1', captionAssetId: 'asset2', thumbAssetId: 'asset3' }); expect(Object.keys(stored).every(k => k.startsWith('o/renders/'))).toBe(true); expect(Object.keys(stored)).toHaveLength(3);
    expect(stored[Object.keys(stored).find(k => k.endsWith('.jpg'))!].subarray(0, 2).toString('hex')).toBe('ffd8');
  }, 120000);
});
describe('RenderService guards (mocked DB)', () => {
  let svc: RenderService; beforeEach(() => { vi.clearAllMocks(); svc = new RenderService({} as any); });
  it('needs an approved script, an in-range selection, and an image logo from the same org', async () => {
    db.script.findFirst = vi.fn(async () => ({ id: 's', status: 'DRAFT' })); await expect(svc.create('o', 'u', 's', { preset: 'SQUARE_1_1' })).rejects.toThrow('Approve');
    db.script.findFirst = vi.fn(async () => ({ id: 's', status: 'APPROVED', approvedVersionId: 'v1' })); db.scriptVersion.findFirst = vi.fn(async () => ({ id: 'v1', lines: [L('A', 'x')] }));
    await expect(svc.create('o', 'u', 's', { preset: 'SQUARE_1_1', lineStart: 0, lineEnd: 5 })).rejects.toThrow('range');
    db.mediaAsset.findFirst = vi.fn(async () => null); const u = '11111111-1111-4111-8111-111111111111'; await expect(svc.create('o', 'u', 's', { preset: 'SQUARE_1_1', logoAssetId: u })).rejects.toThrow('Logo');
    await expect(svc.create('o', 'u', 's', { preset: 'SQUARE_1_1', brandColor: 'red' })).rejects.toThrow();
  });
  it('downloads are org-scoped', async () => { db.mediaAsset.findFirst = vi.fn(async () => null); await expect(svc.download('other', 'a')).rejects.toThrow('not found'); expect(db.mediaAsset.findFirst.mock.calls[0][0].where.orgId).toBe('other'); });
});
