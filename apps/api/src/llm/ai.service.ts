import { Injectable, BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { prisma } from '../prisma';
import { encryptSecret } from '../common/security';
import { LlmService, LlmError, LLM_DEFAULTS, detectEnvLlm, completeWith, LlmProvider } from './llm';

const saveSchema = z.object({
  provider: z.enum(['OPENAI', 'ANTHROPIC', 'GEMINI', 'OPENAI_COMPATIBLE']),
  model: z.string().trim().max(120).optional(),
  baseUrl: z.string().trim().max(500).optional(),
  apiKey: z.string().trim().min(1).max(4000).optional(),
});

const PROVIDERS = Object.entries(LLM_DEFAULTS).map(([id, v]) => ({ id, label: v.label, baseUrl: v.baseUrl, defaultModel: v.model }));

/** Admin setup for the AI writer. The key is encrypted and never returned. */
@Injectable()
export class AiService {
  constructor(private llm: LlmService) {}

  private keyB64() {
    const k = process.env.SECRETS_ENCRYPTION_KEY;
    if (!k) throw new BadRequestException('SECRETS_ENCRYPTION_KEY is not configured on the server');
    return k;
  }
  private audit(actor: string, action: string, meta?: object) { return prisma.auditLog.create({ data: { actorId: actor, action, meta: meta as any } }); }

  async info() {
    const row: any = await (prisma as any).aiSetting?.findUnique({ where: { id: 1 } }).catch(() => null);
    const env = detectEnvLlm();
    let effective: { provider: LlmProvider; baseUrl: string; model: string } | null = null;
    if (row?.enabled && row.encryptedApiKey) {
      const def = LLM_DEFAULTS[row.provider as LlmProvider];
      effective = { provider: row.provider, baseUrl: row.baseUrl || def.baseUrl, model: row.model || def.model };
    } else if (env) {
      effective = { provider: env.provider, baseUrl: env.baseUrl, model: env.model };
    }
    return {
      configured: !!effective,
      source: row?.enabled && row.encryptedApiKey ? 'database' : env ? 'environment' : 'none',
      effective,
      saved: row ? { provider: row.provider, model: row.model, baseUrl: row.baseUrl, hasKey: !!row.encryptedApiKey, credential: row.encryptedApiKey ? '••••••••' + (row.keyLast4 ?? '') : null, enabled: row.enabled } : null,
      environment: env ? { provider: env.provider, model: env.model, baseUrl: env.baseUrl } : null,
      options: PROVIDERS,
    };
  }

  async save(actor: string, input: unknown) {
    const d = saveSchema.parse(input);
    const existing: any = await (prisma as any).aiSetting?.findUnique({ where: { id: 1 } }).catch(() => null);
    const sameProvider = existing?.provider === d.provider;
    const baseUrl = d.baseUrl || (sameProvider ? existing?.baseUrl : null) || null;
    const model = d.model || (sameProvider ? existing?.model : null) || null;
    if (d.provider === 'OPENAI_COMPATIBLE') {
      if (!baseUrl) throw new BadRequestException('Base URL is required for an OpenAI-compatible provider');
      if (!model) throw new BadRequestException('Model name is required for an OpenAI-compatible provider');
    }
    if (baseUrl && !/^https:\/\//i.test(baseUrl)) throw new BadRequestException('Base URL must start with https://');
    const keepKey = sameProvider && !!existing?.encryptedApiKey && existing.enabled !== false;
    if (!d.apiKey && !keepKey) throw new BadRequestException('Enter an API key');
    const keyData = d.apiKey ? { encryptedApiKey: encryptSecret(d.apiKey, this.keyB64()), keyLast4: d.apiKey.slice(-4) } : {};
    const data = { provider: d.provider as any, baseUrl, model, enabled: true, updatedBy: actor, ...keyData };
    await prisma.aiSetting.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
    await this.audit(actor, 'ai.update', { provider: d.provider, model, baseUrl, keyReplaced: !!d.apiKey });
    return this.info();
  }

  async clearKey(actor: string) {
    await prisma.aiSetting.deleteMany({ where: { id: 1 } });
    await this.audit(actor, 'ai.key_delete');
    return this.info();
  }

  /** Sends a tiny prompt through the resolved setup and reports the result. */
  async test(actor: string) {
    const cfg = await this.llm.resolve();
    if (!cfg) return { ok: false, error: 'AI is not configured. Save an API key first.' };
    const started = Date.now();
    try {
      const out = await completeWith(cfg, { system: 'You are a connection test. Reply with OK.', user: 'Reply with OK.', maxTokens: 16 });
      const result = { ok: true, provider: cfg.provider, model: cfg.model, baseUrl: cfg.baseUrl, reply: out.text.slice(0, 80), latencyMs: Date.now() - started };
      await this.audit(actor, 'ai.test', { ok: true, provider: cfg.provider, model: cfg.model });
      return result;
    } catch (e: any) {
      const code = e instanceof LlmError ? e.code : String(e?.message ?? e);
      const map: Record<string, string> = {
        LLM_AUTH: 'The provider rejected the API key. Check the key and try again.',
        LLM_MODEL_NOT_FOUND: 'The provider did not find that model name. Check the model and try again.',
        LLM_RATE_LIMIT: 'The provider rate limit was reached. Try again in a moment.',
        LLM_NETWORK: 'Could not reach the provider. Check the base URL and network.',
        LLM_NOT_CONFIGURED: 'AI is not configured. Save an API key first.',
      };
      const error = map[code] ?? `The provider returned an error (${code}).`;
      await this.audit(actor, 'ai.test', { ok: false, error }).catch(() => {});
      return { ok: false, error };
    }
  }
}
