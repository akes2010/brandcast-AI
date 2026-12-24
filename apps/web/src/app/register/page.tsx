'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import AuthShell from '@/components/AuthShell';
import { Alert } from '@/components/ui';
import { Icon } from '@/components/icons';

export default function Register() {
  const [f, setF] = useState({ name: '', orgName: '', email: '', password: '' });
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const score = (() => {
    const p = f.password;
    let s = 0;
    if (p.length >= 10) s++;
    if (p.length >= 14) s++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
    if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p)) s++;
    return s;
  })();
  const strength = ['Too short', 'Fair', 'Good', 'Strong', 'Very strong'][score];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api('/v1/auth/register', { method: 'POST', body: JSON.stringify(f) });
      setMsg({ ok: true, t: 'Account created. Check your email for the verification link, then log in.' });
    } catch (err: any) {
      setMsg({ ok: false, t: err.message });
    } finally { setBusy(false); }
  }

  return (
    <AuthShell title="Create your account" subtitle="Start your studio in under a minute. No card needed.">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className="label">Your name</label>
            <input id="name" className="input" type="text" required autoComplete="name" placeholder="Ada Obi" value={f.name} onChange={set('name')} />
          </div>
          <div>
            <label htmlFor="orgName" className="label">Brand or company</label>
            <input id="orgName" className="input" type="text" required autoComplete="organization" placeholder="Acme Foods" value={f.orgName} onChange={set('orgName')} />
          </div>
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" className="input" type="email" required autoComplete="email" placeholder="you@company.com" value={f.email} onChange={set('email')} />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <div className="relative">
            <input id="password" className="input !pr-11" type={show ? 'text' : 'password'} required minLength={10} autoComplete="new-password" placeholder="At least 10 characters" value={f.password} onChange={set('password')} />
            <button type="button" onClick={() => setShow(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted transition-colors hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
              <Icon name={show ? 'eye-off' : 'eye'} className="h-4 w-4" />
            </button>
          </div>
          {f.password.length > 0 && (
            <div className="mt-2">
              <div className="flex gap-1" aria-hidden="true">
                {[0, 1, 2, 3].map(i => (
                  <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i < score ? (score <= 1 ? 'bg-danger' : score === 2 ? 'bg-warn' : 'bg-ok') : 'bg-line'}`} />
                ))}
              </div>
              <p className="mt-1 text-xs text-muted">Strength: {strength}. Use 10+ characters with letters and numbers.</p>
            </div>
          )}
        </div>

        {msg && <Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}{msg.ok && <> <Link className="font-semibold underline" href="/login">Go to login</Link></>}</Alert>}

        <button className="btn w-full" disabled={busy}>
          {busy ? <><span className="spinner" aria-hidden="true" /> Creating account…</> : <>Create account <Icon name="arrow-right" className="h-4 w-4" /></>}
        </button>
        <p className="text-center text-sm text-muted">Have an account? <Link className="link" href="/login">Log in</Link></p>
      </form>
    </AuthShell>
  );
}
