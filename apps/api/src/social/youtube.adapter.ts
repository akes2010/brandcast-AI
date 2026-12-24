import { SocialAdapter, SocialError, Tokens, VideoUpload } from './adapter';
export interface YtEndpoints { authBase: string; tokenUrl: string; apiBase: string; uploadBase: string; revokeUrl: string }
const REAL: YtEndpoints = { authBase: 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: 'https://oauth2.googleapis.com/token', apiBase: 'https://www.googleapis.com/youtube/v3', uploadBase: 'https://www.googleapis.com/upload/youtube/v3', revokeUrl: 'https://oauth2.googleapis.com/revoke' };
const SCOPES = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';

/** Written from Google's public documentation (OAuth 2.0 + PKCE, resumable upload). Exercised only against a local fake server; NOT tested against live YouTube. */
export class YouTubeAdapter implements SocialAdapter {
  readonly platform = 'YOUTUBE';
  constructor(private cfg: { clientId?: string; clientSecret?: string } = { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }, private ep: YtEndpoints = REAL) {}
  configured() { return !!(this.cfg.clientId && this.cfg.clientSecret); }
  authUrl({ state, challenge, redirectUri }: { state: string; challenge: string; redirectUri: string }) {
    const q = new URLSearchParams({ client_id: this.cfg.clientId ?? '', redirect_uri: redirectUri, response_type: 'code', scope: SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' });
    return `${this.ep.authBase}?${q}`;
  }
  private async http(url: string, init: RequestInit): Promise<Response> {
    try { return await fetch(url, { ...init, signal: AbortSignal.timeout(init.method === 'PUT' ? 600_000 : 20_000) }); } catch (e: any) { throw new SocialError('NETWORK', `Network error: ${e?.message ?? e}`, true); }
  }
  private async fail(res: Response, what: string): Promise<never> {
    const text = (await res.text().catch(() => '')).slice(0, 300);
    if (res.status === 401 || /invalid_grant/.test(text)) throw new SocialError('AUTH', `${what}: authorisation expired or revoked`, false);
    if (res.status === 429 || (res.status === 403 && /quota|rateLimit/i.test(text))) throw new SocialError('RATE_LIMIT', `${what}: rate or quota limit reached`, true);
    if (res.status >= 500) throw new SocialError('PLATFORM', `${what}: platform error ${res.status}`, true);
    throw new SocialError('INVALID', `${what}: rejected (${res.status}) ${text}`, false);
  }
  private tokens(j: any, prevRefresh?: string): Tokens { return { accessToken: String(j.access_token), refreshToken: j.refresh_token ?? prevRefresh, expiresAt: j.expires_in ? new Date(Date.now() + Number(j.expires_in) * 1000) : undefined, scopes: j.scope }; }
  async exchange(code: string, verifier: string, redirectUri: string) {
    const res = await this.http(this.ep.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: this.cfg.clientId ?? '', client_secret: this.cfg.clientSecret ?? '', redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier }) });
    if (!res.ok) await this.fail(res, 'Sign-in'); const t = this.tokens(await res.json());
    const ch = await this.http(`${this.ep.apiBase}/channels?part=snippet&mine=true`, { method: 'GET', headers: { Authorization: `Bearer ${t.accessToken}` } }); if (!ch.ok) await this.fail(ch, 'Channel lookup');
    const item = ((await ch.json()) as any).items?.[0]; if (!item) throw new SocialError('INVALID', 'No YouTube channel found on this Google account', false);
    return { ...t, accountId: String(item.id), accountName: String(item.snippet?.title ?? item.id) };
  }
  async refresh(refreshToken: string) {
    const res = await this.http(this.ep.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: this.cfg.clientId ?? '', client_secret: this.cfg.clientSecret ?? '', refresh_token: refreshToken, grant_type: 'refresh_token' }) });
    if (!res.ok) await this.fail(res, 'Token refresh'); return this.tokens(await res.json(), refreshToken);
  }
  async publish(t: Tokens, v: VideoUpload) {
    const init = await this.http(`${this.ep.uploadBase}/videos?uploadType=resumable&part=snippet,status`, { method: 'POST',
      headers: { Authorization: `Bearer ${t.accessToken}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(v.data.length), 'X-Upload-Content-Type': v.mime },
      body: JSON.stringify({ snippet: { title: v.title, description: v.description, tags: v.tags, categoryId: '22' }, status: { privacyStatus: v.privacy, selfDeclaredMadeForKids: false } }) });
    if (!init.ok) await this.fail(init, 'Upload start'); const session = init.headers.get('location'); if (!session) throw new SocialError('PLATFORM', 'Upload session missing', true);
    const up = await this.http(session, { method: 'PUT', headers: { 'Content-Type': v.mime, 'Content-Length': String(v.data.length) }, body: new Uint8Array(v.data) }); if (!up.ok) await this.fail(up, 'Upload');
    const id = ((await up.json()) as any).id; if (!id) throw new SocialError('PLATFORM', 'No video id returned', true); return { externalId: String(id), url: `https://www.youtube.com/watch?v=${id}` };
  }
  async revoke(t: Tokens) { const tok = t.refreshToken ?? t.accessToken; await this.http(`${this.ep.revokeUrl}?token=${encodeURIComponent(tok)}`, { method: 'POST' }).catch(() => {}); }
}
