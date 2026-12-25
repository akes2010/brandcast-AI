import { Injectable } from '@nestjs/common';
import { prisma } from '../prisma';
import { decryptSecret } from '../common/security';

export type LlmProvider = 'OPENAI' | 'ANTHROPIC' | 'GEMINI' | 'OPENAI_COMPATIBLE';
export interface LlmResult { text: string; inputTokens?: number; outputTokens?: number }
export interface LlmAdapter { readonly name: string; complete(req: { system: string; user: string; maxTokens: number }): Promise<LlmResult> }
export const LLM = 'LLM';

export interface LlmConfig { provider: LlmProvider; baseUrl: string; model: string; apiKey: string }

/** Default endpoint and default model for each vendor. Admin can override both. */
export const LLM_DEFAULTS: Record<LlmProvider, { label: string; baseUrl: string; model: string }> = {
  OPENAI: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  ANTHROPIC: { label: 'Anthropic (Claude)', baseUrl: 'https://api.anthropic.com', model: 'claude-3-5-haiku-latest' },
  GEMINI: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-2.0-flash' },
  OPENAI_COMPATIBLE: { label: 'OpenAI-compatible (custom URL)', baseUrl: '', model: '' },
};

const KNOWN_ENDPOINTS: { prefix: string; baseUrl: string; model: string; provider: LlmProvider }[] = [
  { prefix: 'gsk_', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', provider: 'OPENAI_COMPATIBLE' },
  { prefix: 'sk-or-', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', provider: 'OPENAI_COMPATIBLE' },
  { prefix: 'xai-', baseUrl: 'https://api.x.ai/v1', model: 'grok-2-latest', provider: 'OPENAI_COMPATIBLE' },
];

const trim = (u: string) => u.replace(/\/+$/, '');

/** Error message is the code, so callers and tests can match it directly. */
export class LlmError extends Error {
  constructor(public code: string, detail?: string) { super(code); this.name = 'LlmError'; if (detail) (this as any).detail = detail; }
}

function providerFromName(name?: string): LlmProvider | null {
  const n = (name ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!n) return null;
  if (n === 'openai') return 'OPENAI';
  if (n === 'anthropic' || n === 'claude') return 'ANTHROPIC';
  if (n === 'gemini' || n === 'google' || n === 'googlegemini') return 'GEMINI';
  if (n === 'openaicompatible' || n === 'compatible' || n === 'custom' || n === 'groq' || n === 'openrouter' || n === 'ollama' || n === 'local') {
    if (n === 'groq') return 'OPENAI_COMPATIBLE';
    if (n === 'openrouter') return 'OPENAI_COMPATIBLE';
    return 'OPENAI_COMPATIBLE';
  }
  return null;
}

/** Reads a token from .env and picks the vendor automatically from the key name or prefix. */
export function detectEnvLlm(env: NodeJS.ProcessEnv = process.env): LlmConfig | null {
  const explicit = providerFromName(env.LLM_PROVIDER);
  let provider: LlmProvider | null = explicit;
  let apiKey = (env.LLM_API_KEY ?? '').trim();
  let baseUrl = (env.LLM_BASE_URL ?? '').trim();
  let model = (env.LLM_MODEL ?? '').trim();

  if (!provider) {
    if (apiKey) {
      const special = KNOWN_ENDPOINTS.find(k => apiKey.startsWith(k.prefix));
      if (special) { provider = special.provider; baseUrl ||= special.baseUrl; model ||= special.model; }
      else if (apiKey.startsWith('sk-ant-')) provider = 'ANTHROPIC';
      else if (apiKey.startsWith('AIza')) provider = 'GEMINI';
      else if (apiKey.startsWith('sk-')) provider = 'OPENAI';
      else provider = baseUrl ? 'OPENAI_COMPATIBLE' : 'OPENAI';
    }
  }
  if (!apiKey) {
    const named: [LlmProvider, string | undefined][] = [
      ['ANTHROPIC', env.ANTHROPIC_API_KEY], ['OPENAI', env.OPENAI_API_KEY],
      ['GEMINI', env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY ?? env.GOOGLE_GENERATIVE_AI_API_KEY],
      ['OPENAI_COMPATIBLE', env.GROQ_API_KEY ?? env.OPENROUTER_API_KEY],
    ];
    for (const [p, k] of named) {
      if (k && k.trim()) { provider ||= p; apiKey = k.trim(); break; }
    }
  }
  if (!provider || !apiKey) return null;

  let defaultBase = LLM_DEFAULTS[provider].baseUrl;
  let defaultModel = LLM_DEFAULTS[provider].model;
  if (provider === 'OPENAI_COMPATIBLE' && !baseUrl) {
    if (env.GROQ_API_KEY && apiKey === env.GROQ_API_KEY.trim()) { defaultBase = 'https://api.groq.com/openai/v1'; defaultModel = 'llama-3.3-70b-versatile'; }
    else if (env.OPENROUTER_API_KEY && apiKey === env.OPENROUTER_API_KEY.trim()) { defaultBase = 'https://openrouter.ai/api/v1'; defaultModel = 'openai/gpt-4o-mini'; }
  }
  const finalBase = trim(baseUrl || defaultBase);
  const finalModel = model || defaultModel;
  if (!finalBase || !finalModel) return null;
  return { provider, baseUrl: finalBase, model: finalModel, apiKey };
}

async function requestJson(url: string, init: RequestInit): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
  } catch (e: any) {
    throw new LlmError('LLM_NETWORK', String(e?.message ?? e));
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    if (res.status === 401 || res.status === 403) throw new LlmError('LLM_AUTH', detail);
    if (res.status === 404) throw new LlmError('LLM_MODEL_NOT_FOUND', detail);
    if (res.status === 429) throw new LlmError('LLM_RATE_LIMIT', detail);
    throw new LlmError(`LLM_HTTP_${res.status}`, detail);
  }
  return res.json().catch(() => ({}));
}

function textOf(content: any): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((c: any) => (typeof c === 'string' ? c : c?.text ?? '')).join('');
  return '';
}

/** Calls one AI vendor with the given configuration. Supports OpenAI, Anthropic, Gemini, and OpenAI-compatible gateways. */
export async function completeWith(cfg: LlmConfig, req: { system: string; user: string; maxTokens: number }): Promise<LlmResult> {
  if (!cfg.apiKey || !cfg.baseUrl || !cfg.model) throw new LlmError('LLM_NOT_CONFIGURED');
  const base = trim(cfg.baseUrl);

  if (cfg.provider === 'ANTHROPIC') {
    const url = /\/v1$/i.test(base) ? `${base}/messages` : `${base}/v1/messages`;
    const j = await requestJson(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: cfg.model, max_tokens: req.maxTokens, system: req.system, messages: [{ role: 'user', content: req.user }] }),
    });
    return { text: Array.isArray(j.content) ? j.content.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('') : '', inputTokens: j.usage?.input_tokens, outputTokens: j.usage?.output_tokens };
  }

  if (cfg.provider === 'GEMINI') {
    const url = `${base}/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
    const j = await requestJson(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: 'user', parts: [{ text: req.user }] }],
        generationConfig: { maxOutputTokens: req.maxTokens },
      }),
    });
    const parts = j.candidates?.[0]?.content?.parts;
    return { text: Array.isArray(parts) ? parts.map((p: any) => p?.text ?? '').join('') : '', inputTokens: j.usageMetadata?.promptTokenCount, outputTokens: j.usageMetadata?.candidatesTokenCount };
  }

  // OPENAI and OPENAI_COMPATIBLE share the chat completions format.
  const j = await requestJson(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({ model: cfg.model, max_tokens: req.maxTokens, messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }] }),
  });
  const choice = j.choices?.[0];
  return { text: textOf(choice?.message?.content), inputTokens: j.usage?.prompt_tokens, outputTokens: j.usage?.completion_tokens };
}

/** Resolves the active AI setup: a saved admin row first, then .env auto-detection. */
@Injectable()
export class LlmService implements LlmAdapter {
  readonly name = 'configured';
  async resolve(): Promise<LlmConfig | null> {
    try {
      if ((prisma as any).aiSetting?.findUnique) {
        const row: any = await prisma.aiSetting.findUnique({ where: { id: 1 } });
        if (row?.enabled && row.encryptedApiKey) {
          const k = process.env.SECRETS_ENCRYPTION_KEY;
          if (k) {
            const provider = row.provider as LlmProvider;
            const def = LLM_DEFAULTS[provider];
            const apiKey = decryptSecret(row.encryptedApiKey, k);
            const baseUrl = trim(row.baseUrl || def.baseUrl);
            const model = row.model || def.model;
            if (baseUrl && model) return { provider, baseUrl, model, apiKey };
          }
        }
      }
    } catch { /* row or table missing: fall back to environment */ }
    return detectEnvLlm();
  }
  async complete(req: { system: string; user: string; maxTokens: number }): Promise<LlmResult> {
    const cfg = await this.resolve();
    if (!cfg) throw new LlmError('LLM_NOT_CONFIGURED');
    return completeWith(cfg, req);
  }
}

/** Back-compat: Anthropic using LLM_API_KEY and LLM_MODEL from .env. */
export class AnthropicLlm implements LlmAdapter {
  readonly name = 'anthropic';
  async complete(req: { system: string; user: string; maxTokens: number }): Promise<LlmResult> {
    const key = process.env.LLM_API_KEY, model = process.env.LLM_MODEL;
    if (!key || !model) throw new LlmError('LLM_NOT_CONFIGURED');
    return completeWith({ provider: 'ANTHROPIC', baseUrl: process.env.LLM_BASE_URL || LLM_DEFAULTS.ANTHROPIC.baseUrl, model, apiKey: key }, req);
  }
}

/** Deterministic stand-in for automated tests. Never wired in production. */
export class MockLlm implements LlmAdapter {
  readonly name = 'mock'; constructor(public reply: string | ((u: string) => string)) {}
  async complete({ user }: { system: string; user: string; maxTokens: number }) { return { text: typeof this.reply === 'function' ? this.reply(user) : this.reply }; }
}
