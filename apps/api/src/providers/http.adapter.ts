import type { ProviderAdapter, ProviderConnection, JobRequest, JobStatus, NormalisedError } from './adapter';

const EXT: Record<string, string> = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg',
  'image/png': 'png', 'image/jpeg': 'jpg', 'text/plain': 'txt',
};
const STATES: Record<string, JobStatus['state']> = {
  QUEUED: 'QUEUED', PENDING: 'QUEUED', STARTING: 'QUEUED',
  RUNNING: 'RUNNING', PROCESSING: 'RUNNING', IN_PROGRESS: 'RUNNING',
  SUCCEEDED: 'SUCCEEDED', SUCCESS: 'SUCCEEDED', COMPLETED: 'SUCCEEDED',
  FAILED: 'FAILED', ERROR: 'FAILED',
  CANCELLED: 'CANCELLED', CANCELED: 'CANCELLED',
};

export class ProviderHttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** A provider connection that speaks the BrandCast provider HTTP contract:
 *  POST {baseUrl}/jobs -> { id }
 *  GET  {baseUrl}/jobs/{id} -> { state, progress?, error? }
 *  POST {baseUrl}/jobs/{id}/cancel
 *  GET  {baseUrl}/jobs/{id}/output -> media bytes with a Content-Type
 *  GET  {baseUrl}/usage/{id} -> { units, unit }
 *  GET  {baseUrl}/health -> 2xx when healthy
 *  See PROVIDER_INTEGRATION_GUIDE.md for the full request and response shapes. */
export class GenericHttpAdapter implements ProviderAdapter {
  readonly name = 'generic-http';
  constructor(private timeoutMs = 20_000) {}

  private url(ctx: ProviderConnection, path: string) { return `${ctx.baseUrl.replace(/\/+$/, '')}${path}`; }
  private headers(ctx: ProviderConnection, json = false): Record<string, string> {
    const h: Record<string, string> = {};
    if (json) h['Content-Type'] = 'application/json';
    const cred = ctx.credential;
    if (cred && ctx.authMethod === 'BEARER') h['Authorization'] = `Bearer ${cred}`;
    else if (cred && ctx.authMethod === 'API_KEY_HEADER') h[ctx.authHeaderName || 'X-API-Key'] = cred;
    else if (cred && ctx.authMethod === 'BASIC') h['Authorization'] = `Basic ${Buffer.from(cred, 'utf8').toString('base64')}`;
    return h;
  }
  private async fetch(ctx: ProviderConnection, path: string, init: RequestInit = {}, timeoutMs = this.timeoutMs): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(this.url(ctx, path), { ...init, headers: { ...this.headers(ctx, !!init.body), ...(init.headers as Record<string, string> ?? {}) }, signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
    } catch (e: any) {
      throw new ProviderHttpError(0, `Provider network error: ${e?.message ?? e}`);
    }
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 300);
      throw new ProviderHttpError(res.status, `Provider returned ${res.status}${text ? `: ${text}` : ''}`);
    }
    return res;
  }
  private normalise(e: any): NormalisedError {
    if (e instanceof ProviderHttpError) {
      const s = e.status;
      if (s === 401 || s === 403) return { code: 'AUTH', message: e.message, retryable: false };
      if (s === 429) return { code: 'RATE_LIMIT', message: e.message, retryable: true };
      if (s === 0 || s >= 500) return { code: 'PROVIDER_DOWN', message: e.message, retryable: true };
      return { code: 'INVALID_INPUT', message: e.message, retryable: false };
    }
    return { code: 'UNKNOWN', message: String(e?.message ?? e).slice(0, 300), retryable: true };
  }

  /** This contract is poll-based; webhook delivery is not offered by the adapter. */
  async handleWebhook() { return null; }
  async health(ctx?: ProviderConnection) {
    if (!ctx) return { ok: false, detail: 'No provider connection' };
    try { await this.fetch(ctx, '/health', { method: 'GET' }, 6000); return { ok: true }; }
    catch (e: any) { return { ok: false, detail: e?.message ?? 'Unhealthy' }; }
  }
  async submit(req: JobRequest, ctx: ProviderConnection) {
    const res = await this.fetch(ctx, '/jobs', { method: 'POST', body: JSON.stringify(req) }, 30_000);
    const j: any = await res.json().catch(() => ({}));
    const id = j.id ?? j.externalId;
    if (typeof id !== 'string' || !id) throw new ProviderHttpError(502, 'Provider did not return a job id');
    return { externalId: id };
  }
  async status(externalId: string, ctx: ProviderConnection): Promise<JobStatus> {
    try {
      const res = await this.fetch(ctx, `/jobs/${encodeURIComponent(externalId)}`, { method: 'GET' });
      const j: any = await res.json().catch(() => ({}));
      const state = STATES[String(j.state ?? '').toUpperCase()];
      if (!state) return { state: 'FAILED', error: { code: 'UNKNOWN', message: 'Provider returned an unknown job state', retryable: false } };
      if (state === 'FAILED') {
        const raw = j.error;
        const retryable = typeof raw === 'object' && raw !== null ? !!raw.retryable : false;
        const code = typeof raw === 'object' && raw !== null && typeof raw.code === 'string' ? raw.code : 'UNKNOWN';
        const message = typeof raw === 'string' ? raw : raw?.message ?? 'Provider reported failure';
        return { state, error: { code, message, retryable } as NormalisedError };
      }
      return { state, progress: typeof j.progress === 'number' ? j.progress : undefined };
    } catch (e: any) { return { state: 'FAILED', error: this.normalise(e) }; }
  }
  async cancel(externalId: string, ctx: ProviderConnection) {
    try { await this.fetch(ctx, `/jobs/${encodeURIComponent(externalId)}/cancel`, { method: 'POST' }); }
    catch (e: any) { if (!(e instanceof ProviderHttpError && e.status === 404)) throw e; }
  }
  async fetchOutput(externalId: string, ctx: ProviderConnection) {
    const res = await this.fetch(ctx, `/jobs/${encodeURIComponent(externalId)}/output`, { method: 'GET' }, 120_000);
    const type = String(res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const mime = EXT[type] ? type : 'application/octet-stream';
    const len = Number(res.headers.get('content-length') ?? '0');
    if (len > 512 * 1024 * 1024) throw new ProviderHttpError(413, 'Provider output is too large');
    const data = Buffer.from(await res.arrayBuffer());
    if (!data.length) throw new ProviderHttpError(502, 'Provider returned an empty output');
    return { data, mime, ext: EXT[mime] ?? 'bin' };
  }
  async usage(externalId: string, ctx: ProviderConnection) {
    try {
      const res = await this.fetch(ctx, `/usage/${encodeURIComponent(externalId)}`, { method: 'GET' });
      const j: any = await res.json().catch(() => null);
      if (!j || typeof j.units !== 'number' || typeof j.unit !== 'string') return null;
      return { units: j.units, unit: j.unit };
    } catch { return null; }
  }
}
