'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
export default function Register() {
  const [f, setF] = useState({ name: '', orgName: '', email: '', password: '' });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await api('/v1/auth/register', { method: 'POST', body: JSON.stringify(f) }); setMsg({ ok: true, t: 'Check your email to verify your account.' }); }
    catch (err: any) { setMsg({ ok: false, t: err.message }); } finally { setBusy(false); }
  }
  return (<form onSubmit={submit} className="mx-auto max-w-sm space-y-4 px-5 py-12">
    <h1 className="text-2xl font-bold">Create your account</h1>
    {(['name', 'orgName', 'email', 'password'] as const).map(k => (
      <label key={k} className="block text-sm">{{ name: 'Your name', orgName: 'Brand or company', email: 'Email', password: 'Password (10+ characters)' }[k]}
        <input className="input mt-1" type={k === 'password' ? 'password' : k === 'email' ? 'email' : 'text'} required minLength={k === 'password' ? 10 : 1}
          autoComplete={k === 'password' ? 'new-password' : k === 'email' ? 'email' : 'off'} value={f[k]} onChange={set(k)} /></label>))}
    <button className="btn w-full" disabled={busy}>{busy ? 'Creating…' : 'Sign up'}</button>
    {msg && <p role="status" className={msg.ok ? 'text-sm' : 'text-sm text-red-500'}>{msg.t}</p>}
    <p className="text-sm text-muted">Have an account? <Link className="underline" href="/login">Log in</Link></p>
  </form>);
}
