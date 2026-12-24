'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import AuthShell from '@/components/AuthShell';
import { Alert } from '@/components/ui';
import { Icon } from '@/components/icons';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api('/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
      setMsg({ ok: true, t: 'If that email is registered, a reset link is on the way. The link is valid for 1 hour.' });
    } catch (x: any) {
      setMsg({ ok: false, t: x.message });
    } finally { setBusy(false); }
  }

  return (
    <AuthShell title="Reset your password" subtitle="Enter your email and we will send you a secure reset link.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <div className="relative">
            <Icon name="mail" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input id="email" className="input !pl-10" type="email" required autoComplete="email" placeholder="you@company.com" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
        </div>
        {msg && <Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert>}
        <button className="btn w-full" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Sending…</> : 'Send reset link'}</button>
        <p className="text-center text-sm"><Link className="link" href="/login">← Back to login</Link></p>
      </form>
    </AuthShell>
  );
}
