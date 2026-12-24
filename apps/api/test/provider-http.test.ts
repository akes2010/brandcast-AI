import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { GenericHttpAdapter } from '../src/providers/http.adapter';

describe('GenericHttpAdapter against a local provider server', () => {
  let srv: http.Server; let base: string; const seen: any[] = []; let mode = 'ok';
  const job = { id: 'job-1', state: 'RUNNING' };
  beforeAll(async () => {
    srv = http.createServer((req, res) => {
      const chunks: Buffer[] = []; req.on('data', c => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks); seen.push({ method: req.method, url: req.url, headers: req.headers, body });
        const json = (s: number, o: any) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
        if (mode === '401') return json(401, { error: 'bad key' });
        if (mode === '500') return json(500, { error: 'down' });
        if (req.url === '/health') return json(200, { ok: true });
        if (req.url === '/jobs' && req.method === 'POST') { job.state = 'RUNNING'; return json(200, { id: job.id }); }
        if (req.url === '/jobs/job-1' && req.method === 'GET') return json(200, { state: job.state, progress: 50 });
        if (req.url === '/jobs/job-1/cancel' && req.method === 'POST') { job.state = 'CANCELLED'; return json(200, {}); }
        if (req.url === '/jobs/job-1/output') { res.writeHead(200, { 'content-type': 'video/mp4' }); return res.end(Buffer.from('fake-mp4')); }
        if (req.url === '/usage/job-1') return json(200, { units: 5, unit: 'second' });
        json(404, { error: 'not found' });
      });
    });
    await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  });
  afterAll(() => srv.close());
  beforeEach(() => { seen.length = 0; mode = 'ok'; job.state = 'RUNNING'; });
  const conn = (o: any = {}) => ({ baseUrl: base, authMethod: 'BEARER' as const, credential: 'secret', ...o });
  const adapter = new GenericHttpAdapter();

  it('submits the job request and returns the provider id', async () => {
    const r = await adapter.submit({ capability: 'VIDEO', mode: 'TEXT_TO_VIDEO', model: 'v1', text: 'hello', durationSec: 5 }, conn());
    expect(r.externalId).toBe('job-1');
    expect(seen[0].headers.authorization).toBe('Bearer secret');
    expect(JSON.parse(seen[0].body.toString())).toMatchObject({ capability: 'VIDEO', mode: 'TEXT_TO_VIDEO', model: 'v1' });
  });
  it('supports API key header, basic and no authentication', async () => {
    await adapter.submit({ capability: 'SPEECH', mode: 'TTS', model: 'm', text: 'x' }, conn({ authMethod: 'API_KEY_HEADER', authHeaderName: 'X-Key' }));
    expect(seen[0].headers['x-key']).toBe('secret');
    await adapter.submit({ capability: 'SPEECH', mode: 'TTS', model: 'm', text: 'x' }, conn({ authMethod: 'BASIC', credential: 'user:pass' }));
    expect(seen[1].headers.authorization).toBe('Basic ' + Buffer.from('user:pass').toString('base64'));
    await adapter.submit({ capability: 'SPEECH', mode: 'TTS', model: 'm', text: 'x' }, conn({ authMethod: 'NONE', credential: null }));
    expect(seen[2].headers.authorization).toBeUndefined();
  });
  it('polls state, downloads output bytes and reads usage', async () => {
    expect(await adapter.status('job-1', conn())).toMatchObject({ state: 'RUNNING', progress: 50 });
    job.state = 'SUCCEEDED';
    expect(await adapter.status('job-1', conn())).toMatchObject({ state: 'SUCCEEDED' });
    const out = await adapter.fetchOutput('job-1', conn());
    expect(out).toMatchObject({ mime: 'video/mp4', ext: 'mp4' }); expect(out.data.toString()).toBe('fake-mp4');
    expect(await adapter.usage('job-1', conn())).toEqual({ units: 5, unit: 'second' });
    expect(await adapter.health(conn())).toEqual({ ok: true });
  });
  it('cancels a job', async () => {
    await adapter.cancel('job-1', conn()); expect(job.state).toBe('CANCELLED');
  });
  it('maps auth failures to non-retryable FAILED and server failures to retryable FAILED', async () => {
    mode = '401'; const a = await adapter.status('job-1', conn()); expect(a.state).toBe('FAILED'); expect(a.error).toMatchObject({ code: 'AUTH', retryable: false });
    await expect(adapter.submit({ capability: 'VIDEO', mode: 'TEXT_TO_VIDEO', model: 'v1' }, conn())).rejects.toThrow('401');
    mode = '500'; const b = await adapter.status('job-1', conn()); expect(b.state).toBe('FAILED'); expect(b.error).toMatchObject({ code: 'PROVIDER_DOWN', retryable: true });
  });
});
