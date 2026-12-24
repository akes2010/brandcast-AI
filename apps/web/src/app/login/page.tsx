'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import AuthShell from '@/components/AuthShell';
import { Alert } from '@/components/ui';
import { Icon } from '@/components/icons';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api('/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      router.replace('/dashboard');
      router.refresh();
    } catch (x: any) {
      const msg = String(x?.message || 'Could not sign in');
      setErr(/invalid credentials/i.test(msg) ? 'Email or password is not correct.' : /not verified/i.test(msg) ? 'Verify your email first. Check your inbox for the link.' : msg);
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your studio and pick up where you stopped.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <div className="relative">
            <Icon name="mail" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input id="email" className="input !pl-10" type="email" required autoComplete="email" placeholder="you@company.com" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <div className="relative">
            <Icon name="lock" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input id="password" className="input !pl-10 !pr-11" type={show ? 'text' : 'password'} required autoComplete="current-password" placeholder="Your password" value={password} onChange={e => setPw(e.target.value)} />
            <button type="button" onClick={() => setShow(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted transition-colors hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
              <Icon name={show ? 'eye-off' : 'eye'} className="h-4 w-4" />
            </button>
          </div>
        </div>

        {err && <Alert>{err}</Alert>}

        <button className="btn w-full" disabled={busy}>
          {busy ? <><span className="spinner" aria-hidden="true" /> Signing in…</> : <>Log in <Icon name="arrow-right" className="h-4 w-4" /></>}
        </button>

        <div className="flex items-center justify-between text-sm">
          <Link className="link" href="/forgot-password">Forgot password?</Link>
          <span className="text-muted">New here? <Link className="link" href="/register">Create account</Link></span>
        </div>
      </form>
    </AuthShell>
  );
}
