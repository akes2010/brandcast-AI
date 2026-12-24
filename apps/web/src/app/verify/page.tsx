'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import AuthShell from '@/components/AuthShell';
import { Alert } from '@/components/ui';
import { Icon } from '@/components/icons';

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

  return (
    <AuthShell title="Verify your email" subtitle="One quick step to unlock your studio.">
      <div className="space-y-5 text-center">
        {state === 'working' && (
          <div className="flex flex-col items-center gap-3 py-6 bc-fade-in" role="status">
            <span className="spinner-brand !h-8 !w-8" />
            <p className="text-sm text-muted">Checking your link…</p>
          </div>
        )}
        {state === 'ok' && (
          <div className="space-y-4 bc-pop">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ok/15 text-ok bc-pulse-ring"><Icon name="check" className="h-7 w-7" /></span>
            <p role="status" className="text-sm text-muted">Your email is verified. Log in and start building your first brand.</p>
            <Link className="btn w-full" href="/login">Go to login <Icon name="arrow-right" className="h-4 w-4" /></Link>
          </div>
        )}
        {state === 'error' && (
          <div className="space-y-4">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger/15 text-danger"><Icon name="alert" className="h-7 w-7" /></span>
            <Alert>{msg}</Alert>
            <Link className="btn-secondary w-full" href="/login">Back to login</Link>
          </div>
        )}
      </div>
    </AuthShell>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><span className="spinner-brand" /></div>}><Verify /></Suspense>;
}
