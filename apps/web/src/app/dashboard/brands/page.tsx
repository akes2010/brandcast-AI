'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
export default function Brands() {
  const org = useOrg(); const [brands, setBrands] = useState<any[]>([]); const [name, setName] = useState(''); const [website, setWebsite] = useState('');
  const [markets, setMarkets] = useState('Nigeria'); const [err, setErr] = useState('');
  const load = useCallback(async () => { if (org) setBrands(await api('/v1/brands', { orgId: org.id })); }, [org]);
  useEffect(() => { load().catch(e => setErr(e.message)); }, [load]);
  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try { await api('/v1/brands', { method: 'POST', orgId: org!.id, body: JSON.stringify({ name, website: website || undefined, targetMarkets: markets.split(',').map(s => s.trim()).filter(Boolean) }) });
      setName(''); setWebsite(''); await load(); } catch (x: any) { setErr(x.message); }
  }
  if (!org) return <p className="p-6 text-muted">Loading…</p>;
  return (<div className="mx-auto max-w-3xl p-5">
    <Link href="/dashboard" className="text-sm underline">← Dashboard</Link>
    <h1 className="mt-2 text-2xl font-bold">Brands</h1>
    <form onSubmit={create} className="card mt-4 space-y-3">
      <label className="block text-sm">Brand name<input className="input mt-1" required value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="block text-sm">Website (optional)<input className="input mt-1" type="url" value={website} onChange={e => setWebsite(e.target.value)} /></label>
      <label className="block text-sm">Target markets (comma separated)<input className="input mt-1" value={markets} onChange={e => setMarkets(e.target.value)} /></label>
      <button className="btn">Add brand</button>{err && <p role="alert" className="text-sm text-red-500">{err}</p>}
    </form>
    <ul className="mt-4 space-y-2">{brands.map(b => <li key={b.id}><Link className="card block hover:border-brand" href={`/dashboard/brands/detail?id=${b.id}`}><strong>{b.name}</strong><span className="block text-sm text-muted">{b.website ?? 'No website'}</span></Link></li>)}
      {!brands.length && <li className="text-sm text-muted">No brands yet.</li>}</ul>
  </div>);
}
