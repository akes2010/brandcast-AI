'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import AuthShell from '@/components/AuthShell';
import { Alert } from '@/components/ui';
import { Icon } from '@/components/icons';

function Reset() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    if (password !== confirm) { setMsg('Passwords do not match.'); return; }
    if (!token) { setMsg('Reset token is missing. Open the link from your email again.'); return; }
    setBusy(true);
    try {
      await api('/v1/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) });
      setOk(true);
    } catch (x: any) { setMsg(x.message); } finally { setBusy(false); }
  }

  if (ok) {
    return (
      <AuthShell title="Password updated" subtitle="You can sign in with your new password now.">
        <div className="space-y-5 text-center bc-pop">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ok/15 text-ok"><Icon name="check" className="h-7 w-7" /></span>
          <p className="text-sm text-muted">Your password was changed. All older sessions were signed out for safety.</p>
          <Link className="btn w-full" href="/login">Go to login <Icon name="arrow-right" className="h-4 w-4" /></Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Pick a strong password. You will be signed out on other devices.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="password" className="label">New password</label>
          <div className="relative">
            <input id="password" className="input !pr-11" type={show ? 'text' : 'password'} required minLength={10} autoComplete="new-password" placeholder="At least 10 characters" value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted transition-colors hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
              <Icon name={show ? 'eye-off' : 'eye'} className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="confirm" className="label">Confirm password</label>
          <input id="confirm" className="input" type={show ? 'text' : 'password'} required minLength={10} autoComplete="new-password" placeholder="Type the password again" value={confirm} onChange={e => setConfirm(e.target.value)} />
          {confirm.length > 0 && confirm !== password && <p className="hint text-danger">Passwords do not match yet.</p>}
        </div>
        {msg && <Alert>{msg}</Alert>}
        <button className="btn w-full" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Saving…</> : 'Save password'}</button>
        <p className="text-center text-sm"><Link className="link" href="/login">← Back to login</Link></p>
      </form>
    </AuthShell>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><span className="spinner-brand" /></div>}><Reset /></Suspense>;
}
