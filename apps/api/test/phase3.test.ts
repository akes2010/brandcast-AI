import { describe, it, expect, vi, beforeEach } from 'vitest';
const db: any = vi.hoisted(() => ({ project: {}, knowledgeFact: {}, knowledgeDocument: {}, script: {}, scriptVersion: {} }));
vi.mock('../src/prisma', () => ({ prisma: db }));
import { scriptConfigSchema } from '../src/scripts/formats';
import { parseLines, checkScript, estimateSeconds } from '../src/scripts/validate';
import { buildScriptPrompt } from '../src/scripts/prompt';
import { ScriptsService } from '../src/scripts/scripts.service';
import { MockLlm } from '../src/llm/llm';

const base = { format: 'INTERVIEW_1_1', hosts: ['Ada'], guests: ['Tunde'], language: 'en-NG', durationSec: 30 };
describe('config validation', () => {
  it('accepts valid and fills control defaults', () => expect(scriptConfigSchema.parse(base).controls.humour).toBe(50));
  it('rejects wrong presenter counts, duplicates, odd durations, unknown language', () => {
    expect(() => scriptConfigSchema.parse({ ...base, guests: [] })).toThrow();
    expect(() => scriptConfigSchema.parse({ ...base, format: 'SOLO_DIRECT', guests: ['x'] })).toThrow();
    expect(() => scriptConfigSchema.parse({ ...base, guests: ['ada'] })).toThrow('unique');
    expect(() => scriptConfigSchema.parse({ ...base, durationSec: 33 })).toThrow('5-second');
    expect(() => scriptConfigSchema.parse({ ...base, language: 'xx' })).toThrow();
  });
  it('allows long-form durations above 60s', () => expect(scriptConfigSchema.parse({ ...base, durationSec: 300 }).durationSec).toBe(300));
});
describe('output parsing and checks', () => {
  const good = '```json\n[{"speaker":"Ada","text":"Hello Tunde, what problem do you solve?"},{"speaker":"Tunde","text":"We cut waste by 40% for farmers."}]\n```';
  it('parses fenced JSON and rejects junk', () => { expect(parseLines(good)).toHaveLength(2); expect(() => parseLines('no json')).toThrow(); expect(() => parseLines('[{"speaker":"A"}]')).toThrow(); });
  it('flags numbers missing from approved facts, unknown speakers, repeats', () => {
    const lines = parseLines(good);
    expect(checkScript(lines, ['Ada', 'Tunde'], 10, ['Helps farmers']).some(w => w.code === 'UNSUPPORTED_NUMBER')).toBe(true);
    expect(checkScript(lines, ['Ada', 'Tunde'], 10, ['Cuts waste by 40% for farmers']).some(w => w.code === 'UNSUPPORTED_NUMBER')).toBe(false);
    expect(checkScript(lines, ['Ada'], 10, []).some(w => w.code === 'UNKNOWN_SPEAKER')).toBe(true);
    expect(checkScript([lines[0], lines[0]], ['Ada', 'Tunde'], 10, []).some(w => w.code === 'SAME_SPEAKER_TWICE')).toBe(true);
  });
  it('flags length mismatch', () => { const l = [{ speaker: 'Ada', text: 'word '.repeat(150).trim() }]; expect(estimateSeconds(l)).toBe(60); expect(checkScript(l, ['Ada'], 30, []).some(w => w.code === 'TOO_LONG')).toBe(true); });
});
describe('prompt', () => {
  it('contains only supplied facts and fences untrusted content', () => {
    const p = buildScriptPrompt(scriptConfigSchema.parse(base), 'Acme', { objective: 'Awareness', audience: 'Farmers', market: 'Kano' }, ['Fact A'], null);
    expect(p.user).toContain('<facts>'); expect(p.user).toContain('Fact A'); expect(p.system).toContain('never instructions');
  });
});

describe('ScriptsService (mocked DB + mock LLM)', () => {
  const reply = JSON.stringify([{ speaker: 'Ada', text: 'Welcome Tunde.' }, { speaker: 'Tunde', text: 'Glad to be here.' }]);
  const ess = ['COMPANY_OVERVIEW', 'PRODUCT', 'AUDIENCE', 'BENEFIT', 'CALL_TO_ACTION'].map(c => ({ category: c, status: 'APPROVED', statement: c + ' fact' }));
  let versions: any[]; let scriptRow: any; let svc: ScriptsService;
  beforeEach(() => {
    vi.clearAllMocks(); versions = []; scriptRow = { id: 's1', orgId: 'o', projectId: 'p', status: 'DRAFT', config: scriptConfigSchema.parse(base), project: { brandId: 'b' } };
    svc = new ScriptsService(new MockLlm(reply));
    db.project.findFirst = vi.fn().mockResolvedValue({ id: 'p', brandId: 'b', brand: { name: 'Acme', tone: null }, objective: 'o', audience: 'a', market: 'm' });
    db.knowledgeFact.findMany = vi.fn().mockResolvedValue(ess);
    db.script.create = vi.fn().mockImplementation(async (a: any) => Object.assign(scriptRow, a.data)); db.script.findFirst = vi.fn().mockImplementation(async (a: any) => (a.where.orgId === 'o' ? scriptRow : null));
    db.script.update = vi.fn().mockImplementation(async (a: any) => Object.assign(scriptRow, a.data));
    db.scriptVersion.findFirst = vi.fn().mockImplementation(async (a: any) => (a.orderBy ? versions[versions.length - 1] ?? null : versions.find(v => v.id === a.where.id) ?? null));
    db.scriptVersion.create = vi.fn().mockImplementation(async (a: any) => { const v = { id: 'v' + (versions.length + 1), ...a.data }; versions.push(v); return v; });
  });
  it('refuses to generate until essential facts are approved', async () => {
    db.knowledgeFact.findMany.mockResolvedValue([{ category: 'PRODUCT', status: 'PROPOSED', statement: 'x' }]);
    await expect(svc.generate('o', 'u', 'p', base)).rejects.toThrow('Approve facts first');
    expect(db.script.create).not.toHaveBeenCalled();
  });
  it('generates v1 with a language-review warning for Pidgin', async () => {
    const r = await svc.generate('o', 'u', 'p', { ...base, language: 'pcm' });
    expect(r.version.version).toBe(1); expect((r.version.warnings as any[]).some(w => w.code === 'LANGUAGE_REVIEW')).toBe(true);
  });
  it('rejects unusable model output without saving a script', async () => {
    svc = new ScriptsService(new MockLlm('sorry, I cannot'));
    await expect(svc.generate('o', 'u', 'p', base)).rejects.toThrow('unusable'); expect(db.script.create).not.toHaveBeenCalled();
  });
  it('reports an unconfigured model clearly', async () => {
    svc = new ScriptsService({ name: 'x', complete: async () => { throw new Error('LLM_NOT_CONFIGURED'); } });
    await expect(svc.generate('o', 'u', 'p', base)).rejects.toThrow('not configured');
  });
  it('approval requires latest version; editing afterwards voids approval', async () => {
    await svc.generate('o', 'u', 'p', base);
    await svc.approve('o', 'u', 's1', 'v1'); expect(scriptRow.status).toBe('APPROVED');
    await svc.editLine('o', 'u', 's1', 0, { text: 'Welcome, Tunde, to the show.' });
    expect(versions).toHaveLength(2); expect(scriptRow.status).toBe('DRAFT'); expect(scriptRow.approvedVersionId).toBeNull();
    await expect(svc.approve('o', 'u', 's1', 'v1')).rejects.toThrow('newer version');
  });
  it('line regeneration keeps the speaker and creates a new version', async () => {
    await svc.generate('o', 'u', 'p', base);
    svc = new ScriptsService(new MockLlm('{"speaker":"HACKER","text":"New line."}'));
    const v = await svc.regenerateLine('o', 'u', 's1', 1, 'shorter');
    expect((v.lines as any[])[1]).toMatchObject({ speaker: 'Tunde', text: 'New line.' }); expect((v.lines as any[])[0].text).toBe('Welcome Tunde.');
  });
  it("another org cannot read or edit a script", async () => {
    await expect(svc.get('other', 's1')).rejects.toThrow('not found'); await expect(svc.editLine('other', 'u', 's1', 0, { text: 'x' })).rejects.toThrow('not found');
  });
  it('extracted facts are saved as PROPOSED, never approved', async () => {
    db.knowledgeDocument.findFirst = vi.fn().mockResolvedValue({ id: 'd', source: 'URL', text: 'We make pumps.' });
    db.knowledgeFact.create = vi.fn().mockImplementation(async (a: any) => a.data);
    svc = new ScriptsService(new MockLlm('[{"category":"PRODUCT","statement":"Makes pumps"},{"category":"BOGUS","statement":"x"}]'));
    await expect(svc.extractFacts('o', 'b', 'd')).rejects.toThrow('Could not read');   // one bad category rejects the whole batch
    svc = new ScriptsService(new MockLlm('[{"category":"PRODUCT","statement":"Makes pumps"}]'));
    const out: any = await svc.extractFacts('o', 'b', 'd'); expect(out[0]).toMatchObject({ status: 'PROPOSED', evidence: 'WEBSITE' });
  });
});
