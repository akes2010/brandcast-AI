import { createHmac, timingSafeEqual } from 'crypto';
export interface InitInput { reference: string; email: string; amountMinor: number; currency: string; callbackUrl: string; metadata?: Record<string, string> }
export interface Verification { status: 'success' | 'failed' | 'pending'; amountMinor: number; currency: string }
export interface PaymentGateway {
  readonly name: string;
  initialize(i: InitInput): Promise<{ authorizationUrl: string }>;
  verify(reference: string): Promise<Verification>;
  /** Returns the event only if the signature is valid, otherwise null. */
  parseWebhook(rawBody: Buffer, signature: string | undefined): { event: string; reference?: string } | null;
}
export const GATEWAY = 'PAYMENT_GATEWAY';

/** Paystack: written from its public API documentation, NOT yet tested against the live service. */
export class PaystackGateway implements PaymentGateway {
  readonly name = 'PAYSTACK';
  constructor(private secret: string, private base = 'https://api.paystack.co') {}
  private async call(path: string, init: RequestInit = {}) {
    const res = await fetch(`${this.base}${path}`, { ...init, headers: { Authorization: `Bearer ${this.secret}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000) });
    const j: any = await res.json().catch(() => ({})); if (!res.ok || j.status === false) throw new Error(`PAYSTACK_${res.status}`); return j;
  }
  async initialize(i: InitInput) {
    const j = await this.call('/transaction/initialize', { method: 'POST', body: JSON.stringify({ email: i.email, amount: i.amountMinor, currency: i.currency, reference: i.reference, callback_url: i.callbackUrl, metadata: i.metadata }) });
    return { authorizationUrl: String(j.data.authorization_url) };
  }
  async verify(reference: string): Promise<Verification> {
    const j = await this.call(`/transaction/verify/${encodeURIComponent(reference)}`); const s = j.data?.status;
    return { status: s === 'success' ? 'success' : s === 'failed' || s === 'abandoned' || s === 'reversed' ? 'failed' : 'pending', amountMinor: Number(j.data?.amount), currency: String(j.data?.currency) };
  }
  parseWebhook(raw: Buffer, signature?: string) {
    if (!signature) return null; const expected = createHmac('sha512', this.secret).update(raw).digest('hex');
    const a = Buffer.from(expected), b = Buffer.from(signature); if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try { const j = JSON.parse(raw.toString('utf8')); return { event: String(j.event), reference: j.data?.reference ? String(j.data.reference) : undefined }; } catch { return null; }
  }
}
