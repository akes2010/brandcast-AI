import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { detectEnvLlm, completeWith, LlmError } from '../src/llm/llm';

describe('detectEnvLlm: automatic vendor and model detection', () => {
  it('returns null with no key', () => {
    expect(detectEnvLlm({})).toBeNull();
  });
  it('detects vendor from the key prefix and fills a default model', () => {
    expect(detectEnvLlm({ LLM_API_KEY: 'sk-ant-abc' })).toMatchObject({ provider: 'ANTHROPIC', model: 'claude-3-5-haiku-latest', baseUrl: 'https://api.anthropic.com' });
    expect(detectEnvLlm({ LLM_API_KEY: 'AIzaSy123' })).toMatchObject({ provider: 'GEMINI', model: 'gemini-2.0-flash' });
    expect(detectEnvLlm({ LLM_API_KEY: 'sk-proj-123' })).toMatchObject({ provider: 'OPENAI', model: 'gpt-4o-mini' });
    expect(detectEnvLlm({ LLM_API_KEY: 'gsk_123' })).toMatchObject({ provider: 'OPENAI_COMPATIBLE', baseUrl: 'https://api.groq.com/openai/v1' });
    expect(detectEnvLlm({ LLM_API_KEY: 'sk-or-123' })).toMatchObject({ provider: 'OPENAI_COMPATIBLE', baseUrl: 'https://openrouter.ai/api/v1' });
  });
  it('accepts vendor-specific env names', () => {
    expect(detectEnvLlm({ OPENAI_API_KEY: 'x' })).toMatchObject({ provider: 'OPENAI', apiKey: 'x' });
    expect(detectEnvLlm({ ANTHROPIC_API_KEY: 'x' })).toMatchObject({ provider: 'ANTHROPIC', apiKey: 'x' });
    expect(detectEnvLlm({ GOOGLE_API_KEY: 'x' })).toMatchObject({ provider: 'GEMINI', apiKey: 'x' });
    expect(detectEnvLlm({ GROQ_API_KEY: 'x' })).toMatchObject({ provider: 'OPENAI_COMPATIBLE', baseUrl: 'https://api.groq.com/openai/v1', apiKey: 'x' });
  });
  it('honours explicit overrides and custom base URLs', () => {
    expect(detectEnvLlm({ LLM_API_KEY: 'plain', LLM_PROVIDER: 'openai-compatible', LLM_BASE_URL: 'https://ai.example.com/v1/', LLM_MODEL: 'my-model' }))
      .toEqual({ provider: 'OPENAI_COMPATIBLE', baseUrl: 'https://ai.example.com/v1', model: 'my-model', apiKey: 'plain' });
    expect(detectEnvLlm({ LLM_PROVIDER: 'OPENAI_COMPATIBLE', LLM_API_KEY: 'k' })).toBeNull();
  });
});

describe('completeWith against a local fake vendor server', () => {
  let srv: http.Server; let base: string; const seen: any[] = []; let mode = 'ok';
  beforeAll(async () => {
    srv = http.createServer((req, res) => {
      const chunks: Buffer[] = []; req.on('data', c => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString();
        seen.push({ method: req.method, url: req.url, headers: req.headers, body });
        const json = (s: number, o: any) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
        if (mode === '401') return json(401, { error: 'bad key' });
        if (mode === '429') return json(429, { error: 'slow down' });
        if (req.url?.endsWith('/chat/completions')) return json(200, { choices: [{ message: { content: 'openai reply' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } });
        if (req.url?.endsWith('/v1/messages')) return json(200, { content: [{ type: 'text', text: 'anth' }, { type: 'text', text: 'ropic' }], usage: { input_tokens: 4, output_tokens: 1 } });
        if (req.url?.includes(':generateContent')) return json(200, { candidates: [{ content: { parts: [{ text: 'gemini reply' }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } });
        json(404, { error: 'not found' });
      });
    });
    await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  });
  afterAll(() => srv.close());
  beforeEach(() => { seen.length = 0; mode = 'ok'; });
  const req = { system: 'sys', user: 'hello', maxTokens: 100 };

  it('calls OpenAI-compatible chat completions with a bearer token', async () => {
    const out = await completeWith({ provider: 'OPENAI', baseUrl: base + '/', model: 'm1', apiKey: 'k1' }, req);
    expect(out).toEqual({ text: 'openai reply', inputTokens: 3, outputTokens: 2 });
    expect(seen[0].url).toBe('/chat/completions');
    expect(seen[0].headers.authorization).toBe('Bearer k1');
    expect(JSON.parse(seen[0].body)).toMatchObject({ model: 'm1', max_tokens: 100, messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hello' }] });
  });
  it('calls Anthropic messages with x-api-key and joins text blocks', async () => {
    const out = await completeWith({ provider: 'ANTHROPIC', baseUrl: base, model: 'claude-x', apiKey: 'k2' }, req);
    expect(out).toEqual({ text: 'anthropic', inputTokens: 4, outputTokens: 1 });
    expect(seen[0].url).toBe('/v1/messages');
    expect(seen[0].headers['x-api-key']).toBe('k2');
    expect(seen[0].headers['anthropic-version']).toBe('2023-06-01');
    expect(JSON.parse(seen[0].body)).toMatchObject({ model: 'claude-x', system: 'sys' });
  });
  it('calls Gemini generateContent with a key header and system instruction', async () => {
    const out = await completeWith({ provider: 'GEMINI', baseUrl: base, model: 'gemini-x', apiKey: 'k3' }, req);
    expect(out).toEqual({ text: 'gemini reply', inputTokens: 5, outputTokens: 2 });
    expect(seen[0].url).toBe('/v1beta/models/gemini-x:generateContent');
    expect(seen[0].headers['x-goog-api-key']).toBe('k3');
    expect(JSON.parse(seen[0].body).systemInstruction.parts[0].text).toBe('sys');
  });
  it('maps auth, rate limit and network failures to clear error codes', async () => {
    mode = '401';
    await expect(completeWith({ provider: 'OPENAI', baseUrl: base, model: 'm', apiKey: 'k' }, req)).rejects.toMatchObject({ code: 'LLM_AUTH' });
    mode = '429';
    await expect(completeWith({ provider: 'OPENAI', baseUrl: base, model: 'm', apiKey: 'k' }, req)).rejects.toBeInstanceOf(LlmError);
    await expect(completeWith({ provider: 'OPENAI', baseUrl: 'http://127.0.0.1:1', model: 'm', apiKey: 'k' }, req)).rejects.toMatchObject({ code: 'LLM_NETWORK' });
  });
  it('refuses to call with an incomplete setup', async () => {
    await expect(completeWith({ provider: 'OPENAI', baseUrl: base, model: 'm', apiKey: '' }, req)).rejects.toMatchObject({ code: 'LLM_NOT_CONFIGURED' });
  });
});
