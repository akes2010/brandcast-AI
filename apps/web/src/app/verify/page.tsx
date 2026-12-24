'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
function Verify() {
  const token = useSearchParams().get('token');
  const [state, setState] = useState<'working' | 'ok' | 'error'>('working');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!token) { setState('error'); setMsg('Verification token is missing.'); return; }
    api(`/v1/auth/verify-email?token=${encodeURIComponent(token)}`, { method: 'POST' })
      .then(() => setState('ok'))
      .catch((e: any) => { setState('error'); setMsg(e.message); });
  }, [token]);
  return (<div className="mx-auto max-w-sm space-y-4 px-5 py-12">
    <h1 className="text-2xl font-bold">Verify your email</h1>
    {state === 'working' && <p className="text-sm text-muted">Verifying…</p>}
    {state === 'ok' && <p role="status" className="text-sm">Your email is verified. You can log in now.</p>}
    {state === 'error' && <p role="alert" className="text-sm text-red-500">{msg}</p>}
    <Link className="btn inline-block" href="/login">Go to login</Link>
  </div>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Verify /></Suspense>; }
