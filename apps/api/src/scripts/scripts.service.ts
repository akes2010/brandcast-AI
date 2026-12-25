import { Injectable, Inject, NotFoundException, BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { prisma } from '../prisma';
import { LlmAdapter, LLM } from '../llm/llm';
import { assessReadiness } from '../brands/readiness';
import { CATEGORIES } from '../brands/readiness';
import { scriptConfigSchema, ScriptConfig, SCRIPT_LANGS } from './formats';
import { buildScriptPrompt, buildLinePrompt, buildExtractPrompt } from './prompt';
import { parseLines, lineSchema, checkScript, Line } from './validate';

@Injectable()
export class ScriptsService {
  constructor(@Inject(LLM) private llm: LlmAdapter) {}

  private async ask(p: { system: string; user: string; maxTokens: number }) {
    try { return await this.llm.complete(p); }
    catch (e: any) {
      const code = String(e?.message ?? '');
      if (code === 'LLM_NOT_CONFIGURED') throw new ServiceUnavailableException('AI writing is not configured yet. Ask an administrator to add an AI key in AI setup.');
      if (code === 'LLM_AUTH') throw new ServiceUnavailableException('The AI key was rejected by the provider. Ask an administrator to check it in AI setup.');
      if (code === 'LLM_MODEL_NOT_FOUND') throw new ServiceUnavailableException('The configured AI model was not found. Ask an administrator to check the model name in AI setup.');
      if (code === 'LLM_RATE_LIMIT') throw new ServiceUnavailableException('The AI provider is rate limiting. Please retry in a moment.');
      throw new ServiceUnavailableException('The AI writer is temporarily unavailable. Please retry.');
    }
  }
  private async approvedFacts(orgId: string, brandId: string) {
    const all = await prisma.knowledgeFact.findMany({ where: { orgId, brandId } });
    return { facts: all.filter((f: any) => f.status === 'APPROVED'), readiness: assessReadiness(all as any) };
  }
  private async script(orgId: string, id: string) {
    const s = await prisma.script.findFirst({ where: { id, orgId }, include: { project: true } });
    if (!s) throw new NotFoundException('Script not found'); return s;
  }
  private async latest(scriptId: string) { return prisma.scriptVersion.findFirst({ where: { scriptId }, orderBy: { version: 'desc' } }); }
  private async addVersion(s: any, lines: Line[], source: 'AI' | 'AI_LINE_REGEN' | 'USER_EDIT', userId: string, facts: string[]) {
    const cfg = s.config as ScriptConfig; const prev = await this.latest(s.id);
    const warnings = checkScript(lines, [...cfg.hosts, ...cfg.guests], cfg.durationSec, facts);
    const note = SCRIPT_LANGS[cfg.language]?.reviewNote; if (note) warnings.push({ code: 'LANGUAGE_REVIEW', message: note });
    const v = await prisma.scriptVersion.create({ data: { orgId: s.orgId, scriptId: s.id, version: (prev?.version ?? 0) + 1, lines: lines as any, warnings: warnings as any, source, createdBy: userId } });
    if (s.status === 'APPROVED') await prisma.script.update({ where: { id: s.id }, data: { status: 'DRAFT', approvedVersionId: null, approvedBy: null, approvedAt: null } }); // any change voids approval
    return v;
  }

  async generate(orgId: string, userId: string, projectId: string, input: unknown) {
    const config = scriptConfigSchema.parse(input);
    const project = await prisma.project.findFirst({ where: { id: projectId, orgId }, include: { brand: true } });
    if (!project) throw new NotFoundException('Project not found');
    const { facts, readiness } = await this.approvedFacts(orgId, project.brandId);
    if (!readiness.ready) throw new BadRequestException(`Approve facts first. Missing: ${readiness.missingEssential.join(', ')}`);
    const out = await this.ask(buildScriptPrompt(config, project.brand.name, project as any, facts.map((f: any) => f.statement), project.brand.tone));
    let lines: Line[]; try { lines = parseLines(out.text); } catch { throw new BadRequestException('The AI returned an unusable script. Please try again.'); }
    const script = await prisma.script.create({ data: { orgId, projectId, config: config as any, createdBy: userId } });
    const v = await this.addVersion({ ...script, orgId }, lines, 'AI', userId, facts.map((f: any) => f.statement));
    return { scriptId: script.id, version: v };
  }

  async get(orgId: string, id: string) {
    const s = await this.script(orgId, id);
    return { script: s, version: await this.latest(id) };
  }
  list(orgId: string, projectId: string) { return prisma.script.findMany({ where: { orgId, projectId }, orderBy: { createdAt: 'desc' } }); }

  async editLine(orgId: string, userId: string, id: string, index: number, input: unknown) {
    const s = await this.script(orgId, id); const cur = await this.latest(id); const lines = [...(cur!.lines as Line[])];
    if (!Number.isInteger(index) || index < 0 || index >= lines.length) throw new BadRequestException('No such line');
    lines[index] = lineSchema.parse({ ...lines[index], ...(input as object) });
    return this.addVersion(s, lines, 'USER_EDIT', userId, (await this.facts(orgId, s)).map((f: any) => f.statement));
  }
  private async facts(orgId: string, s: any) { return (await this.approvedFacts(orgId, s.project.brandId)).facts; }

  /** Regenerates a single line without rebuilding the project. */
  async regenerateLine(orgId: string, userId: string, id: string, index: number, instruction?: string) {
    const s = await this.script(orgId, id); const cur = await this.latest(id); const lines = [...(cur!.lines as Line[])];
    if (!Number.isInteger(index) || index < 0 || index >= lines.length) throw new BadRequestException('No such line');
    const facts = (await this.facts(orgId, s)).map((f: any) => f.statement);
    const out = await this.ask(buildLinePrompt(s.config as ScriptConfig, lines, index, facts, instruction));
    let l: Line; try { l = lineSchema.parse(JSON.parse(out.text.match(/\{[\s\S]*\}/)![0])); } catch { throw new BadRequestException('The AI returned an unusable line. Please try again.'); }
    lines[index] = { ...l, speaker: lines[index].speaker };
    return this.addVersion(s, lines, 'AI_LINE_REGEN', userId, facts);
  }

  async approve(orgId: string, userId: string, id: string, versionId: string) {
    const s = await this.script(orgId, id); const v = await prisma.scriptVersion.findFirst({ where: { id: versionId, scriptId: id, orgId } });
    if (!v) throw new NotFoundException('Version not found');
    const latest = await this.latest(id); if (latest!.id !== v.id) throw new ConflictException('A newer version exists. Review the latest version.');
    const blocking = (v.warnings as any[]).filter(w => w.code === 'UNKNOWN_SPEAKER');
    if (blocking.length) throw new BadRequestException('Fix speaker errors before approving.');
    return prisma.script.update({ where: { id: s.id }, data: { status: 'APPROVED', approvedVersionId: v.id, approvedBy: userId, approvedAt: new Date() } });
  }

  /** Proposes facts from a document. They stay PROPOSED until a person approves them. */
  async extractFacts(orgId: string, brandId: string, docId: string) {
    const doc = await prisma.knowledgeDocument.findFirst({ where: { id: docId, brandId, orgId } });
    if (!doc) throw new NotFoundException('Document not found');
    const out = await this.ask(buildExtractPrompt(doc.text));
    let items: { category: string; statement: string }[];
    try { items = z.array(z.object({ category: z.enum(CATEGORIES), statement: z.string().trim().min(1).max(2000) })).max(30).parse(JSON.parse(out.text.match(/\[[\s\S]*\]/)![0])); }
    catch { throw new BadRequestException('Could not read the AI result. Please try again.'); }
    const created = [];
    for (const i of items) created.push(await prisma.knowledgeFact.create({ data: { orgId, brandId, category: i.category as any, statement: i.statement, status: 'PROPOSED', evidence: doc.source === 'URL' ? 'WEBSITE' : 'DOCUMENT', sourceDocId: doc.id } }));
    return created;
  }
}
