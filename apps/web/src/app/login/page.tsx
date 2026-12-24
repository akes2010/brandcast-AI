'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
export default function Login() {
  const r = useRouter(); const [email, setEmail] = useState(''); const [password, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); r.push('/dashboard'); }
    catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }
  return (<form onSubmit={submit} className="mx-auto max-w-sm space-y-4 px-5 py-12">
    <h1 className="text-2xl font-bold">Log in</h1>
    <label className="block text-sm">Email<input className="input mt-1" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
    <label className="block text-sm">Password<input className="input mt-1" type="password" required autoComplete="current-password" value={password} onChange={e => setPw(e.target.value)} /></label>
    <button className="btn w-full" disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
    {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
    <p className="text-sm text-muted"><Link className="underline" href="/register">Create account</Link> · <Link className="underline" href="/forgot-password">Forgot password?</Link></p>
  </form>);
}
