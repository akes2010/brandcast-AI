'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, PageHeader, StatusBadge } from '@/components/ui';
import { Icon } from '@/components/icons';

function Social() {
  const q = useSearchParams();
  const router = useRouter();
  const org = useOrg();
  const [platforms, setPlatforms] = useState<any[] | null>(null);
  const [conns, setConns] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [pkg, setPkg] = useState<any>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busyId, setBusyId] = useState('');

  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const load = useCallback(async () => {
    if (!org) return;
    setPlatforms(await call('/v1/social/platforms'));
    setConns(await call('/v1/social/connections'));
    setJobs(await call('/v1/social/publish'));
  }, [org, call]);
  useEffect(() => { load().catch(e => setMsg({ ok: false, t: e.message })); const t = setInterval(() => load().catch(() => {}), 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    const code = q.get('code'), state = q.get('state');
    if (!org || !code || !state) return;
    call('/v1/social/callback', { method: 'POST', body: JSON.stringify({ code, state }) })
      .then(() => { setMsg({ ok: true, t: 'Account connected.' }); load(); })
      .catch(e => setMsg({ ok: false, t: e.message }))
      .finally(() => router.replace('/dashboard/social'));
  }, [org, q, call, load, router]);

  const run = async (id: string, fn: () => Promise<any>, ok = '') => {
    setBusyId(id); setMsg(null);
    try { await fn(); if (ok) setMsg({ ok: true, t: ok }); await load(); }
    catch (e: any) { setMsg({ ok: false, t: e.message }); }
    finally { setBusyId(''); }
  };

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;
  const scheduled = jobs.filter(j => j.state === 'SCHEDULED').length;

  return (
    <div className="bc-page">
      <PageHeader title="Social accounts and publishing" subtitle="Connect accounts, schedule posts, or get a manual package to post yourself." icon="share" />

      {msg && <div className="mb-5"><Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6">
          <section className="card">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Platforms</h2>
              <Icon name="share" className="h-4 w-4 text-muted" />
            </div>
            <div className="mt-4 space-y-3">
              {!platforms ? [0, 1, 2].map(i => <div key={i} className="skeleton h-20 w-full" />) : platforms.map((p, i) => (
                <div key={p.key} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4 text-sm bc-fade-up bc-delay-${Math.min(i + 1, 6)}`}>
                  <div className="min-w-0">
                    <p className="font-semibold">{p.label}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">{p.note}</p>
                  </div>
                  {p.directPublishBuilt && p.configured ? (
                    <button className="btn btn-sm w-full sm:w-auto" disabled={busyId === p.key}
                      onClick={() => run(p.key, async () => { const r: any = await call('/v1/social/connect', { method: 'POST', body: JSON.stringify({ platform: p.key }) }); window.location.href = r.url; })}>
                      <Icon name="link" className="h-3.5 w-3.5" /> Connect
                    </button>
                  ) : (
                    <span className="badge badge-muted normal-case">{p.directPublishBuilt ? 'Not configured on this server' : 'Manual package only'}</span>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Connected accounts</h2>
              <span className="badge badge-muted">{conns.length}</span>
            </div>
            {conns.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No accounts connected yet. Connect a platform above or use a manual package.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm">
                {conns.map(c => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3.5">
                    <span className="min-w-0">
                      <span className="block font-semibold capitalize">{c.platform.toLowerCase()} · {c.accountName}</span>
                      <span className="mt-0.5 block"><StatusBadge state={c.status} /></span>
                    </span>
                    <button className="btn-danger btn-sm" disabled={busyId === c.id}
                      onClick={() => confirm('Disconnect this account? Scheduled posts for it will be cancelled.') && run(c.id, () => call(`/v1/social/connections/${c.id}`, { method: 'DELETE' }), 'Account disconnected.')}>
                      Disconnect
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">We never see or store your password.</p>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">Posts</h2>
                <p className="text-sm text-muted">{jobs.length} total{scheduled ? ` · ${scheduled} scheduled` : ''}</p>
              </div>
              <Link href="/dashboard/clips" className="link text-sm">Get an export</Link>
            </div>
            {jobs.length === 0 ? (
              <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line py-8 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand/10 text-brand"><Icon name="share" /></span>
                <p className="text-sm text-muted">Nothing yet. Share an export from the clips page.</p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3 text-sm">
                {jobs.map(j => (
                  <li key={j.id} className="rounded-2xl border border-line p-4 bc-fade-in">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 font-semibold">{j.title}</p>
                      <StatusBadge state={j.state} />
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {j.platform.toLowerCase()} · {j.mode.toLowerCase()}{j.scheduledAt ? ` · ${new Date(j.scheduledAt).toLocaleString()}` : ''}
                    </p>
                    {j.error && <p className="mt-2 text-xs text-danger">{j.error}</p>}
                    {j.externalUrl && <a className="link mt-2 inline-flex items-center gap-1 text-sm" href={j.externalUrl} target="_blank" rel="noreferrer">View post <Icon name="external" className="h-3.5 w-3.5" /></a>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {j.state === 'SCHEDULED' && (
                        <button className="btn-secondary btn-sm" disabled={busyId === j.id} onClick={() => run(j.id, () => call(`/v1/social/publish/${j.id}/cancel`, { method: 'POST', body: '{}' }), 'Post cancelled.')}>Cancel</button>
                      )}
                      {j.mode === 'MANUAL' && (
                        <button className="btn-secondary btn-sm" disabled={busyId === j.id} onClick={() => run(j.id, async () => setPkg(await call(`/v1/social/publish/${j.id}/package`)))}>
                          <Icon name="document" className="h-3.5 w-3.5" /> Manual package
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {pkg && (
            <section className="card space-y-3 text-sm bc-fade-up">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">Manual publishing package · {pkg.platform.toLowerCase()}</h2>
                <button type="button" className="btn-ghost btn-icon !min-h-[32px] !min-w-[32px] !p-0" onClick={() => setPkg(null)} aria-label="Close package"><Icon name="close" className="h-4 w-4" /></button>
              </div>
              <p className="font-medium">{pkg.title}</p>
              <textarea className="input" readOnly rows={6} value={pkg.caption} aria-label="Caption to copy" />
              <div className="flex flex-wrap gap-2">
                {[['video', 'Video'], ['captions', 'Captions file'], ['thumbnail', 'Thumbnail']].map(([k, n]) => pkg.assets[k] && (
                  <a key={k} className="btn-secondary btn-sm" href={`/api/v1/assets/${pkg.assets[k]}/download`}><Icon name="download" className="h-3.5 w-3.5" /> {n}</a>
                ))}
              </div>
              <p className="text-xs text-muted">{pkg.note}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex justify-center py-24"><span className="spinner-brand" /></div>}><Social /></Suspense>;
}
