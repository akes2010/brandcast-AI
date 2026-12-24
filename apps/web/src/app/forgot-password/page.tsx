'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
export default function Forgot() {
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg('');
    try { await api('/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }); setMsg('If that email is registered, a reset link has been sent.'); }
    catch (x: any) { setMsg(x.message); } finally { setBusy(false); }
  }
  return (<form onSubmit={submit} className="mx-auto max-w-sm space-y-4 px-5 py-12">
    <h1 className="text-2xl font-bold">Reset your password</h1>
    <label className="block text-sm">Email<input className="input mt-1" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
    <button className="btn w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
    {msg && <p role="status" className="text-sm">{msg}</p>}
    <p className="text-sm text-muted"><Link className="underline" href="/login">Back to login</Link></p>
  </form>);
}
