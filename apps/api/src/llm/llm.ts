export interface LlmResult { text: string; inputTokens?: number; outputTokens?: number }
export interface LlmAdapter { readonly name: string; complete(req: { system: string; user: string; maxTokens: number }): Promise<LlmResult> }
export const LLM = 'LLM';

/** Anthropic Messages API. Needs LLM_API_KEY and LLM_MODEL in env; nothing is assumed about price or model. UNTESTED against the live API. */
export class AnthropicLlm implements LlmAdapter {
  readonly name = 'anthropic';
  async complete({ system, user, maxTokens }: { system: string; user: string; maxTokens: number }): Promise<LlmResult> {
    const key = process.env.LLM_API_KEY, model = process.env.LLM_MODEL;
    if (!key || !model) throw new Error('LLM_NOT_CONFIGURED');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }), signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`LLM_HTTP_${res.status}`);
    const j: any = await res.json();
    return { text: (j.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join(''), inputTokens: j.usage?.input_tokens, outputTokens: j.usage?.output_tokens };
  }
}
/** Deterministic stand-in for automated tests. Never wired in production. */
export class MockLlm implements LlmAdapter {
  readonly name = 'mock'; constructor(public reply: string | ((u: string) => string)) {}
  async complete({ user }: { system: string; user: string; maxTokens: number }) { return { text: typeof this.reply === 'function' ? this.reply(user) : this.reply }; }
}
