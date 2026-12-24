'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
const usd = (m: number) => `$${(m / 1_000_000).toFixed(2)}`;
function Production() {
  const script = useSearchParams().get('script'); const org = useOrg();
  const [tier, setTier] = useState('ECONOMY'); const [ratio, setRatio] = useState('9:16'); const [est, setEst] = useState<any>(null); const [jobs, setJobs] = useState<any[]>([]); const [msg, setMsg] = useState('');
  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const refresh = useCallback(() => call<any[]>(`/v1/scripts/${script}/jobs`).then(setJobs).catch(() => {}), [call, script]);
  useEffect(() => { if (!org || !script) return; refresh(); const t = setInterval(refresh, 4000); return () => clearInterval(t); }, [org, script, refresh]);
  const body = () => JSON.stringify({ tier, aspectRatio: ratio });
  const run = async (fn: () => Promise<any>) => { setMsg(''); try { await fn(); } catch (e: any) { setMsg(e.message); } };
  if (!org || !script) return <p className="p-6 text-muted">Loading…</p>;
  return (<div className="mx-auto max-w-3xl space-y-5 p-5"><Link href="/dashboard/projects" className="text-sm underline">← Projects</Link><h1 className="text-2xl font-bold">Production</h1>
    <section className="card space-y-3"><label className="block text-sm">Tier<select className="input mt-1" value={tier} onChange={e => { setTier(e.target.value); setEst(null); }}><option>ECONOMY</option><option>STANDARD</option><option>PREMIUM</option></select></label>
      <label className="block text-sm">Format<select className="input mt-1" value={ratio} onChange={e => { setRatio(e.target.value); setEst(null); }}>{['9:16', '16:9', '1:1', '4:5'].map(r => <option key={r}>{r}</option>)}</select></label>
      <button className="btn" onClick={() => run(async () => setEst(await call(`/v1/scripts/${script}/production/estimate`, { method: 'POST', body: body() })))}>Get estimate</button></section>
    {est && <section className="card space-y-2" aria-live="polite"><h2 className="font-semibold">Estimate: {est.totalCredits} credits ({usd(est.totalPriceMicroUsd)}) for {est.scenes} scene(s)</h2>
      <p className="text-sm">You have {est.availableCredits} credits. {!est.enoughCredits && <Link className="underline" href="/dashboard/billing">Buy credits</Link>}</p>
      {est.problems.length > 0 && <p className="text-sm text-red-500">{est.problems.length} step(s) have no available engine. Nothing can start until an administrator configures one.</p>}
      <ul className="text-sm">{est.lines.map((l: any, i: number) => <li key={i}>Scene {l.scene + 1} · {l.capability.toLowerCase()} · {l.provider}/{l.model} · {usd(l.priceMicroUsd)}{l.limitations.length ? ` · ${l.limitations.join('; ')}` : ''}</li>)}</ul>
      <p className="text-xs text-muted">{est.note}</p>
      <button className="btn" disabled={est.problems.length > 0 || !est.enoughCredits} onClick={() => run(async () => { await call(`/v1/scripts/${script}/production`, { method: 'POST', body: JSON.stringify({ tier, aspectRatio: ratio, acceptedPriceMicroUsd: est.totalPriceMicroUsd }) }); setEst(null); refresh(); })}>Confirm and start</button></section>}
    {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
    {jobs.length > 0 && <section className="card"><h2 className="font-semibold">Jobs</h2><ul className="mt-2 space-y-1 text-sm">{jobs.map(j => <li key={j.id} className="flex justify-between gap-2"><span>Scene {j.sceneIndex + 1} · {j.capability.toLowerCase()} {j.isMock && <em className="text-muted">(DEMO)</em>}</span>
      <span>{j.state.toLowerCase()}{j.error ? ` — ${j.error}` : ''} {['QUEUED', 'RUNNING'].includes(j.state) && <button className="underline" onClick={() => run(async () => { await call(`/v1/jobs/${j.id}/cancel`, { method: 'POST', body: '{}' }); refresh(); })}>cancel</button>}</span></li>)}</ul>
      <p className="mt-2 text-xs text-muted">You can leave this page. Jobs keep running and appear here when you return.</p></section>}</div>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Production /></Suspense>; }
