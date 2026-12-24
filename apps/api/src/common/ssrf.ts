import { lookup } from 'dns/promises';
import * as net from 'net';
import http from 'http';
import https from 'https';

export type Resolver = (host: string) => Promise<{ address: string; family: number }[]>;
const defaultResolver: Resolver = h => lookup(h, { all: true });

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === '::' || l === '::1' || l.startsWith('::ffff:')) return true; // loopback, unspecified, v4-mapped (blocked conservatively)
    return /^(fc|fd|fe[89ab]|ff)/.test(l);
  }
  return true; // unknown format: refuse
}

export class UnsafeUrlError extends Error {}

/** Validates scheme, port, credentials and ALL resolved addresses. Returns a validated IP to connect to (prevents DNS rebinding). */
export async function resolveSafe(raw: string, resolver: Resolver = defaultResolver) {
  let u: URL;
  try { u = new URL(raw); } catch { throw new UnsafeUrlError('Invalid URL'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new UnsafeUrlError('Only http/https allowed');
  if (u.username || u.password) throw new UnsafeUrlError('Credentials in URL not allowed');
  if (u.port && u.port !== '80' && u.port !== '443') throw new UnsafeUrlError('Port not allowed');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) throw new UnsafeUrlError('Host not allowed');
  const addrs = net.isIP(host) ? [{ address: host, family: net.isIP(host) }] : await resolver(host).catch(() => { throw new UnsafeUrlError('DNS lookup failed'); });
  if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) throw new UnsafeUrlError('Address not allowed');
  return { url: u, address: addrs[0].address, family: addrs[0].family };
}

export function htmlToText(html: string): string {
  return html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

interface FetchOpts { maxBytes?: number; timeoutMs?: number; maxRedirects?: number; resolver?: Resolver }

/** Fetches a public web page: re-validates every redirect hop, pins the validated IP, caps size and time, accepts text/html|plain only. */
export async function safeFetchText(raw: string, o: FetchOpts = {}): Promise<{ finalUrl: string; text: string }> {
  const { maxBytes = 2_000_000, timeoutMs = 8000, maxRedirects = 3, resolver } = o;
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const { url, address, family } = await resolveSafe(current, resolver);
    const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const mod = url.protocol === 'https:' ? https : http;
      const req = mod.request(url, {
        method: 'GET', timeout: timeoutMs, headers: { 'User-Agent': 'BrandCastBot/1.0', Accept: 'text/html,text/plain' },
        lookup: ((_h: string, opts: any, cb: any) => (opts?.all ? cb(null, [{ address, family }]) : cb(null, address, family))) as any,
      }, resolve);
      req.on('timeout', () => req.destroy(new Error('Timeout')));
      req.on('error', reject); req.end();
    });
    const loc = res.headers.location;
    if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && loc) { res.resume(); current = new URL(loc, url).toString(); continue; }
    if (!res.statusCode || res.statusCode >= 400) { res.resume(); throw new UnsafeUrlError(`Remote returned ${res.statusCode}`); }
    const ct = String(res.headers['content-type'] ?? '');
    if (!/^text\/(html|plain)/i.test(ct)) { res.resume(); throw new UnsafeUrlError('Unsupported content type'); }
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of res) { size += c.length; if (size > maxBytes) { res.destroy(); throw new UnsafeUrlError('Response too large'); } chunks.push(c); }
    const body = Buffer.concat(chunks).toString('utf8');
    return { finalUrl: url.toString(), text: /html/i.test(ct) ? htmlToText(body) : body.trim() };
  }
  throw new UnsafeUrlError('Too many redirects');
}
