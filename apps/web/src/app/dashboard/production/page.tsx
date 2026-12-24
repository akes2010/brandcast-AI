'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { Icon } from '@/components/icons';

const usd = (m: number) => `$${(m / 1_000_000).toFixed(2)}`;
const RATIOS = ['9:16', '16:9', '1:1', '4:5'];

function Production() {
  const script = useSearchParams().get('script');
  const org = useOrg();
  const [tier, setTier] = useState('ECONOMY');
  const [ratio, setRatio] = useState('9:16');
  const [est, setEst] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const refresh = useCallback(() => call<any[]>(`/v1/scripts/${script}/jobs`).then(setJobs).catch(() => {}), [call, script]);
  useEffect(() => { if (!org || !script) return; refresh(); const t = setInterval(refresh, 4000); return () => clearInterval(t); }, [org, script, refresh]);

  const run = async (fn: () => Promise<any>, ok = '') => { setBusy(true); setMsg(''); try { await fn(); if (ok) setMsg(ok); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const body = () => JSON.stringify({ tier, aspectRatio: ratio });

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;
  if (!script) return <EmptyState icon="play" title="Choose an approved script first" body="Production runs on an approved script. Open a project, write a script, then approve it."
    action={<Link href="/dashboard/projects" className="btn">Go to projects <Icon name="arrow-right" className="h-4 w-4" /></Link>} />;

  return (
    <div className="bc-page">
      <PageHeader title="Production" subtitle="Get a price estimate, then start video generation. You can leave this page while jobs run." icon="play"
        actions={<Link href="/dashboard/projects" className="btn-secondary"><Icon name="arrow-left" className="h-4 w-4" /> Projects</Link>} />

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <section className="card h-fit space-y-4" aria-label="Production settings">
          <div>
            <h2 className="font-semibold">Settings</h2>
            <p className="mt-0.5 text-sm text-muted">Pick a quality tier and video format.</p>
          </div>
          <div>
            <label htmlFor="tier" className="label">Tier</label>
            <select id="tier" className="input" value={tier} onChange={e => { setTier(e.target.value); setEst(null); }}>
              <option value="ECONOMY">Economy</option><option value="STANDARD">Standard</option><option value="PREMIUM">Premium</option>
            </select>
          </div>
          <fieldset>
            <legend className="label">Format</legend>
            <div className="grid grid-cols-4 gap-2">
              {RATIOS.map(r => (
                <button key={r} type="button" onClick={() => { setRatio(r); setEst(null); }} aria-pressed={ratio === r}
                  className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition-all ${ratio === r ? 'border-brand bg-brand/10 text-brand shadow-sm' : 'border-line text-muted hover:border-brand/40 hover:text-fg'}`}>
                  {r}
                </button>
              ))}
            </div>
          </fieldset>
          <button className="btn w-full" disabled={busy} onClick={() => run(async () => setEst(await call(`/v1/scripts/${script}/production/estimate`, { method: 'POST', body: body() })))}>
            {busy ? <><span className="spinner" aria-hidden="true" /> Checking…</> : <><Icon name="coin" className="h-4 w-4" /> Get estimate</>}
          </button>
          {msg && <Alert>{msg}</Alert>}
        </section>

        <section className="min-w-0 space-y-6">
          {est ? (
            <div className="card space-y-4 bc-fade-up" aria-live="polite">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">Estimated total</p>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight">{est.totalCredits} <span className="text-base font-semibold text-muted">credits</span></p>
                  <p className="text-sm text-muted">{usd(est.totalPriceMicroUsd)} · {est.scenes} scene{est.scenes === 1 ? '' : 's'}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="text-muted">Your balance</p>
                  <p className="text-lg font-bold">{est.availableCredits} credits</p>
                  {!est.enoughCredits && <Link className="link text-sm" href="/dashboard/billing">Buy credits</Link>}
                </div>
              </div>
              {est.problems.length > 0 && (
                <Alert kind="info">{est.problems.length} step{est.problems.length === 1 ? '' : 's'} have no available engine. Nothing can start until an administrator configures one.</Alert>
              )}
              <ul className="space-y-2 text-sm">
                {est.lines.map((l: any, i: number) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-2.5">
                    <span className="font-medium">Scene {l.scene + 1} <span className="font-normal text-muted">· {l.capability.toLowerCase()}</span> <span className="block text-xs text-muted">{l.provider}/{l.model}</span></span>
                    <span className="text-right">
                      <span className="font-semibold">{usd(l.priceMicroUsd)}</span>
                      {l.limitations.length > 0 && <span className="block max-w-xs text-xs text-muted">{l.limitations.join('; ')}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted">{est.note}</p>
              <button className="btn w-full sm:w-auto" disabled={busy || est.problems.length > 0 || !est.enoughCredits}
                onClick={() => run(async () => { await call(`/v1/scripts/${script}/production`, { method: 'POST', body: JSON.stringify({ tier, aspectRatio: ratio, acceptedPriceMicroUsd: est.totalPriceMicroUsd }) }); setEst(null); await refresh(); }, 'Production started. Jobs appear below.')}>
                <Icon name="play" className="h-4 w-4" /> Confirm and start
              </button>
            </div>
          ) : (
            <div className="card flex flex-col items-center justify-center gap-3 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/10 text-brand bc-float"><Icon name="play" className="h-7 w-7" /></span>
              <p className="font-semibold">No estimate yet</p>
              <p className="max-w-sm text-sm text-muted">Pick your settings on the left and press <strong>Get estimate</strong> to see the credit cost before anything starts.</p>
            </div>
          )}

          {jobs.length > 0 && (
            <div className="card">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Jobs</h2>
                <span className="text-xs text-muted">Updates every 4 seconds</span>
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                {jobs.map(j => (
                  <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-3 bc-fade-in">
                    <span className="font-medium">Scene {j.sceneIndex + 1} <span className="font-normal text-muted">· {j.capability.toLowerCase()}</span>{j.isMock && <em className="ml-2 text-xs not-italic text-muted">(demo)</em>}</span>
                    <span className="flex items-center gap-2">
                      <StatusBadge state={j.state} />
                      {j.error && <span className="max-w-[16rem] truncate text-xs text-danger">{j.error}</span>}
                      {['QUEUED', 'RUNNING'].includes(j.state) && (
                        <button className="btn-ghost btn-sm" onClick={() => run(async () => { await call(`/v1/jobs/${j.id}/cancel`, { method: 'POST', body: '{}' }); await refresh(); })}>Cancel</button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">You can leave this page. Jobs keep running and appear here when you return.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex justify-center py-24"><span className="spinner-brand" /></div>}><Production /></Suspense>;
}
