'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
const blank = { brandId: '', name: '', objective: 'Brand awareness', audience: '', market: 'Nigeria', language: 'en-NG' };
export default function Projects() {
  const org = useOrg(); const [projects, setProjects] = useState<any[]>([]); const [brands, setBrands] = useState<any[]>([]); const [f, setF] = useState(blank); const [err, setErr] = useState('');
  const load = useCallback(async () => { if (!org) return; const [p, b] = await Promise.all([api('/v1/projects', { orgId: org.id }), api('/v1/brands', { orgId: org.id })]); setProjects(p); setBrands(b); setF(x => ({ ...x, brandId: x.brandId || b[0]?.id || '' })); }, [org]);
  useEffect(() => { load().catch(e => setErr(e.message)); }, [load]);
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function create(e: React.FormEvent) { e.preventDefault(); setErr(''); try { await api('/v1/projects', { method: 'POST', orgId: org!.id, body: JSON.stringify(f) }); setF({ ...blank, brandId: f.brandId }); await load(); } catch (x: any) { setErr(x.message); } }
  if (!org) return <p className="p-6 text-muted">Loading…</p>;
  return (<div className="mx-auto max-w-3xl p-5"><Link href="/dashboard" className="text-sm underline">← Dashboard</Link><h1 className="mt-2 text-2xl font-bold">Projects</h1>
    {!brands.length ? <p className="card mt-4 text-sm">Create a brand first.</p> :
    <form onSubmit={create} className="card mt-4 space-y-3">
      <label className="block text-sm">Brand<select className="input mt-1" value={f.brandId} onChange={set('brandId')}>{brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      {(['name', 'objective', 'audience', 'market'] as const).map(k => <label key={k} className="block text-sm">{k[0].toUpperCase() + k.slice(1)}<input className="input mt-1" required value={f[k]} onChange={set(k)} /></label>)}
      <label className="block text-sm">Spoken language<select className="input mt-1" value={f.language} onChange={set('language')}>{[['en', 'English'], ['en-NG', 'Nigerian English'], ['pcm', 'Nigerian Pidgin'], ['yo', 'Yoruba'], ['ig', 'Igbo'], ['ha', 'Hausa'], ['fr', 'French']].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <button className="btn">Create project</button>{err && <p role="alert" className="text-sm text-red-500">{err}</p>}</form>}
    <ul className="mt-4 space-y-2">{projects.map(p => <li key={p.id}><Link className="card block hover:border-brand" href={`/dashboard/script?project=${p.id}&lang=${p.language}`}><strong>{p.name}</strong><span className="block text-sm text-muted">{p.objective} · {p.market} · {p.status.toLowerCase()}</span></Link></li>)}</ul></div>);
}
