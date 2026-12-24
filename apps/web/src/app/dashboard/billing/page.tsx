'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, PageHeader } from '@/components/ui';
import { Icon } from '@/components/icons';

const money = (minor: number, cur: string) => new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(minor / 100);

function Billing() {
  const ref = useSearchParams().get('reference');
  const org = useOrg();
  const [wallet, setWallet] = useState<any>(null);
  const [packs, setPacks] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [buying, setBuying] = useState('');

  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const load = useCallback(async () => {
    if (!org) return;
    const [w, p] = await Promise.all([call<any>('/v1/billing/wallet'), call<any[]>('/v1/billing/packs')]);
    setWallet(w); setPacks(p);
    await call<any[]>('/v1/billing/ledger?limit=20').then(setLedger).catch(() => setLedger([]));
  }, [org, call]);
  useEffect(() => { load().catch(e => setMsg({ ok: false, t: e.message })); }, [load]);
  useEffect(() => {
    if (!org || !ref) return;
    call<any>(`/v1/billing/verify?reference=${encodeURIComponent(ref)}`)
      .then(r => {
        const status = r.status;
        setMsg({ ok: status === 'SUCCESS', t: status === 'SUCCESS' ? 'Payment confirmed. Credits added.' : status === 'PENDING' ? 'Payment not confirmed yet. Refresh in a moment.' : 'Payment was not successful. You have not been charged credits.' });
        load();
      })
      .catch(e => setMsg({ ok: false, t: e.message }));
  }, [org, ref, call, load]);

  const buy = async (id: string) => {
    setMsg(null); setBuying(id);
    try { const r = await call<any>('/v1/billing/checkout', { method: 'POST', body: JSON.stringify({ packId: id }) }); window.location.href = r.authorizationUrl; }
    catch (e: any) { setMsg({ ok: false, t: e.message }); setBuying(''); }
  };

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;

  return (
    <div className="bc-page">
      <PageHeader title="Credits and billing" subtitle="Buy credits to produce videos and clips. Credits are added only after payment is confirmed." icon="coin" />

      {msg && <div className="mb-5"><Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert></div>}

      <section className="brand-gradient relative mb-6 overflow-hidden rounded-3xl p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -right-8 -top-10 h-48 w-48 rounded-full bg-white/15 blur-2xl bc-float" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-white/75">Available credits</p>
            <p className="mt-1 text-5xl font-extrabold tracking-tight">{wallet ? wallet.available : <span className="inline-block h-12 w-24 animate-pulse rounded-xl bg-white/20 align-middle" />}</p>
            {wallet?.reserved > 0 && <p className="mt-2 text-sm text-white/80">{wallet.reserved} held for running jobs. Unused credits return when jobs finish.</p>}
            {wallet?.reserved === 0 && <p className="mt-2 text-sm text-white/80">Ready to spend on scripts, production, and clips.</p>}
          </div>
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 backdrop-blur"><Icon name="coin" className="h-8 w-8" /></span>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <section className="card">
          <h2 className="font-semibold">Buy credits</h2>
          <p className="mt-0.5 text-sm text-muted">You are taken to the payment provider. The server confirms every payment.</p>
          {packs.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-line p-5 text-sm text-muted">No credit packs are available yet. Check back soon or ask an administrator to add packs.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {packs.map((p, i) => (
                <div key={p.id} className={`relative flex flex-col rounded-2xl border border-line p-4 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lg bc-fade-up bc-delay-${Math.min(i + 1, 6)}`}>
                  <p className="font-semibold">{p.name}</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight">{p.credits} <span className="text-sm font-medium text-muted">credits</span></p>
                  <p className="mt-1 text-sm text-muted">{money(p.priceMinor, p.currency)}</p>
                  <button className="btn mt-4 w-full" disabled={buying === p.id} onClick={() => buy(p.id)}>
                    {buying === p.id ? <><span className="spinner" aria-hidden="true" /> Opening…</> : 'Buy'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="font-semibold">Recent activity</h2>
          {ledger.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No credit activity yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {ledger.map(l => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block font-medium capitalize">{l.type.toLowerCase()}{l.reason ? ` · ${l.reason}` : ''}</span>
                    <span className="block text-xs text-muted">{new Date(l.createdAt).toLocaleString()}</span>
                  </span>
                  <span className={`shrink-0 font-semibold ${l.availableDelta > 0 ? 'text-ok' : l.availableDelta < 0 ? 'text-danger' : 'text-muted'}`}>
                    {l.availableDelta > 0 ? '+' : ''}{l.availableDelta}
                    <span className="block text-right text-[11px] font-normal text-muted">now {l.availableAfter}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex justify-center py-24"><span className="spinner-brand" /></div>}><Billing /></Suspense>;
}
