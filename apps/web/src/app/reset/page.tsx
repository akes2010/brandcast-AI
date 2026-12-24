'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
function Reset() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState(''); const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg('');
    if (password !== confirm) { setMsg('Passwords do not match.'); return; }
    if (!token) { setMsg('Reset token is missing.'); return; }
    setBusy(true);
    try { await api('/v1/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }); setOk(true); }
    catch (x: any) { setMsg(x.message); } finally { setBusy(false); }
  }
  if (ok) return (<div className="mx-auto max-w-sm space-y-4 px-5 py-12">
    <h1 className="text-2xl font-bold">Password updated</h1>
    <p role="status" className="text-sm">Your password was changed. All existing sessions were signed out.</p>
    <Link className="btn inline-block" href="/login">Log in</Link>
  </div>);
  return (<form onSubmit={submit} className="mx-auto max-w-sm space-y-4 px-5 py-12">
    <h1 className="text-2xl font-bold">Choose a new password</h1>
    <label className="block text-sm">New password<input className="input mt-1" type="password" required minLength={10} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
    <label className="block text-sm">Confirm password<input className="input mt-1" type="password" required minLength={10} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
    <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
    {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
    <p className="text-sm text-muted"><Link className="underline" href="/login">Back to login</Link></p>
  </form>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Reset /></Suspense>; }
