'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
function Social() {
  const q = useSearchParams(); const router = useRouter(); const org = useOrg();
  const [platforms, setPlatforms] = useState<any[]>([]); const [conns, setConns] = useState<any[]>([]); const [jobs, setJobs] = useState<any[]>([]); const [pkg, setPkg] = useState<any>(null); const [msg, setMsg] = useState('');
  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const load = useCallback(async () => { if (!org) return; setPlatforms(await call('/v1/social/platforms')); setConns(await call('/v1/social/connections')); setJobs(await call('/v1/social/publish')); }, [org, call]);
  useEffect(() => { load().catch(e => setMsg(e.message)); const t = setInterval(() => load().catch(() => {}), 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => { const code = q.get('code'), state = q.get('state'); if (!org || !code || !state) return;
    call('/v1/social/callback', { method: 'POST', body: JSON.stringify({ code, state }) }).then(() => { setMsg('Account connected.'); load(); }).catch(e => setMsg(e.message)).finally(() => router.replace('/dashboard/social')); }, [org, q, call, load, router]);
  const run = async (fn: () => Promise<any>) => { setMsg(''); try { await fn(); await load(); } catch (e: any) { setMsg(e.message); } };
  if (!org) return <p className="p-6 text-muted">Loading…</p>;
  return (<div className="mx-auto max-w-3xl space-y-5 p-5"><Link href="/dashboard" className="text-sm underline">← Dashboard</Link><h1 className="text-2xl font-bold">Social accounts and publishing</h1>
    {msg && <p role="status" className="text-sm">{msg}</p>}
    <section className="card space-y-2"><h2 className="font-semibold">Platforms</h2>{platforms.map(p => <div key={p.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm"><span><strong>{p.label}</strong><span className="block text-xs text-muted">{p.note}</span></span>
      {p.directPublishBuilt && p.configured ? <button className="btn" onClick={() => run(async () => { const r: any = await call('/v1/social/connect', { method: 'POST', body: JSON.stringify({ platform: p.key }) }); window.location.href = r.url; })}>Connect</button> : <span className="text-xs text-muted">{p.directPublishBuilt ? 'Not configured on this server' : 'Manual package only'}</span>}</div>)}</section>
    {conns.length > 0 && <section className="card"><h2 className="font-semibold">Connected accounts</h2><ul className="mt-2 space-y-2 text-sm">{conns.map(c => <li key={c.id} className="flex justify-between"><span>{c.platform.toLowerCase()} · {c.accountName} · {c.status.toLowerCase()}</span>
      <button className="underline" onClick={() => confirm('Disconnect this account? Scheduled posts for it will be cancelled.') && run(() => call(`/v1/social/connections/${c.id}`, { method: 'DELETE' }))}>Disconnect</button></li>)}</ul><p className="mt-2 text-xs text-muted">We never see or store your password.</p></section>}
    <section className="card"><h2 className="font-semibold">Posts</h2>{!jobs.length && <p className="text-sm text-muted">Nothing yet. Share an export from the clips page.</p>}
      <ul className="mt-2 space-y-2 text-sm">{jobs.map(j => <li key={j.id} className="rounded-lg border border-line p-3"><strong>{j.title}</strong> · {j.platform.toLowerCase()} · {j.state.toLowerCase().replace('_', ' ')}{j.scheduledAt ? ` · ${new Date(j.scheduledAt).toLocaleString()}` : ''}
        {j.error && <span className="block text-red-500">{j.error}</span>}{j.externalUrl && <a className="block underline" href={j.externalUrl} target="_blank" rel="noreferrer">View post</a>}
        <span className="mt-1 block space-x-3">{j.state === 'SCHEDULED' && <button className="underline" onClick={() => run(() => call(`/v1/social/publish/${j.id}/cancel`, { method: 'POST', body: '{}' }))}>Cancel</button>}
          {j.mode === 'MANUAL' && <button className="underline" onClick={() => run(async () => setPkg(await call(`/v1/social/publish/${j.id}/package`)))}>Manual package</button>}</span></li>)}</ul></section>
    {pkg && <section className="card space-y-2 text-sm"><h2 className="font-semibold">Manual publishing package · {pkg.platform.toLowerCase()}</h2><p className="font-medium">{pkg.title}</p><textarea className="input" readOnly rows={6} value={pkg.caption} aria-label="Caption to copy" />
      <p className="space-x-3">{[['video', 'Video'], ['captions', 'Captions file'], ['thumbnail', 'Thumbnail']].map(([k, n]) => pkg.assets[k] && <a key={k} className="underline" href={`/api/v1/assets/${pkg.assets[k]}/download`}>{n}</a>)}</p><p className="text-xs text-muted">{pkg.note}</p></section>}</div>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Social /></Suspense>; }
