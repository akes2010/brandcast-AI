'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
const money = (minor: number, cur: string) => new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(minor / 100);
function Billing() {
  const ref = useSearchParams().get('reference'); const org = useOrg();
  const [wallet, setWallet] = useState<any>(null); const [packs, setPacks] = useState<any[]>([]); const [ledger, setLedger] = useState<any[]>([]); const [msg, setMsg] = useState('');
  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const load = useCallback(async () => { if (!org) return; setWallet(await call('/v1/billing/wallet')); setPacks(await call('/v1/billing/packs')); await call<any[]>('/v1/billing/ledger?limit=20').then(setLedger).catch(() => setLedger([])); }, [org, call]);
  useEffect(() => { load().catch(e => setMsg(e.message)); }, [load]);
  useEffect(() => { if (!org || !ref) return; call<any>(`/v1/billing/verify?reference=${encodeURIComponent(ref)}`).then(r => { setMsg(r.status === 'SUCCESS' ? 'Payment confirmed. Credits added.' : r.status === 'PENDING' ? 'Payment not confirmed yet. Refresh in a moment.' : 'Payment was not successful. You have not been charged credits.'); load(); }).catch(e => setMsg(e.message)); }, [org, ref, call, load]);
  const buy = async (id: string) => { setMsg(''); try { const r = await call<any>('/v1/billing/checkout', { method: 'POST', body: JSON.stringify({ packId: id }) }); window.location.href = r.authorizationUrl; } catch (e: any) { setMsg(e.message); } };
  if (!org) return <p className="p-6 text-muted">Loading…</p>;
  return (<div className="mx-auto max-w-3xl space-y-5 p-5"><Link href="/dashboard" className="text-sm underline">← Dashboard</Link><h1 className="text-2xl font-bold">Credits and billing</h1>
    {wallet && <section className="card"><p className="text-3xl font-bold">{wallet.available} <span className="text-base font-normal text-muted">credits available</span></p>{wallet.reserved > 0 && <p className="text-sm text-muted">{wallet.reserved} held for running jobs. Unused credits are returned when jobs finish.</p>}</section>}
    {msg && <p role="status" className="text-sm">{msg}</p>}
    <section className="card space-y-2"><h2 className="font-semibold">Buy credits</h2>{!packs.length && <p className="text-sm text-muted">No credit packs are available yet.</p>}
      {packs.map(p => <div key={p.id} className="flex items-center justify-between rounded-lg border border-line p-3"><span><strong>{p.name}</strong> · {p.credits} credits · {money(p.priceMinor, p.currency)}</span><button className="btn" onClick={() => buy(p.id)}>Buy</button></div>)}
      <p className="text-xs text-muted">You are taken to the payment provider. Credits are added only after the payment is confirmed by our server.</p></section>
    {ledger.length > 0 && <section className="card"><h2 className="font-semibold">Recent activity</h2><ul className="mt-2 space-y-1 text-sm">{ledger.map(l => <li key={l.id} className="flex justify-between"><span>{l.type.toLowerCase()}{l.reason ? ` · ${l.reason}` : ''}</span><span>{l.availableDelta > 0 ? '+' : ''}{l.availableDelta} → {l.availableAfter}</span></li>)}</ul></section>}</div>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Billing /></Suspense>; }
