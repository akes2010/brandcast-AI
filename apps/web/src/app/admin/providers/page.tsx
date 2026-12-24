'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
const CAPS = ['VIDEO', 'SPEECH', 'AVATAR', 'LIPSYNC', 'BACKGROUND', 'EDIT'];
const UNITS = ['PER_SECOND', 'PER_VIDEO', 'PER_MINUTE', 'PER_1K_CHARS'];
const usd = (micro: number) => `$${(micro / 1_000_000).toFixed(4)}`;
export default function AdminProviders() {
  const [rows, setRows] = useState<any[]>([]); const [msg, setMsg] = useState(''); const [denied, setDenied] = useState(false);
  const [p, setP] = useState({ name: '', baseUrl: 'https://', credential: '', adapterKey: 'generic-http', authMethod: 'BEARER', authHeaderName: '' });
  const [m, setM] = useState({ providerId: '', modelKey: '', capability: 'VIDEO', modes: 'TEXT_TO_VIDEO', languages: 'en', maxDurationSec: 10, aspectRatios: '9:16,16:9', pricingUnit: 'PER_SECOND', usd: '', quality: 5 });
  const load = useCallback(async () => { try { const r = await api<any[]>('/v1/admin/providers'); setRows(r); setM(x => ({ ...x, providerId: x.providerId || r[0]?.id || '' })); } catch (e: any) { if (/forbidden|unauthor/i.test(e.message)) setDenied(true); else setMsg(e.message); } }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (fn: () => Promise<unknown>, ok = 'Saved.') => { setMsg(''); try { await fn(); setMsg(ok); await load(); } catch (e: any) { setMsg(e.message); } };
  const post = (path: string, body: object, method = 'POST') => api(path, { method, body: JSON.stringify(body) });
  if (denied) return <p className="p-6">Administrator access required.</p>;
  return (<div className="mx-auto max-w-4xl space-y-5 p-5"><Link href="/dashboard" className="text-sm underline">← Dashboard</Link><h1 className="text-2xl font-bold">AI providers</h1>
    <p className="text-sm text-muted">Enter capabilities and prices exactly as published by each provider. Models stay out of customer routing until you verify their pricing.</p>
    <form className="card space-y-3" onSubmit={e => { e.preventDefault(); act(() => post('/v1/admin/providers', { ...p, credential: p.credential || undefined, authHeaderName: p.authHeaderName || undefined }).then(() => setP({ ...p, name: '', credential: '' }))); }}>
      <h2 className="font-semibold">Add provider</h2>
      <input className="input" placeholder="Name" required value={p.name} onChange={e => setP({ ...p, name: e.target.value })} aria-label="Provider name" />
      <input className="input" type="url" placeholder="https://api.provider.com" required value={p.baseUrl} onChange={e => setP({ ...p, baseUrl: e.target.value })} aria-label="Base URL" />
      <div className="grid grid-cols-2 gap-3"><select className="input" value={p.adapterKey} onChange={e => setP({ ...p, adapterKey: e.target.value })} aria-label="Adapter"><option value="generic-http">Provider HTTP contract</option><option value="mock">Mock (demo only)</option></select>
        <select className="input" value={p.authMethod} onChange={e => setP({ ...p, authMethod: e.target.value })} aria-label="Authentication">{['BEARER', 'API_KEY_HEADER', 'BASIC', 'NONE'].map(a => <option key={a}>{a}</option>)}</select></div>
      {p.authMethod === 'API_KEY_HEADER' && <input className="input" placeholder="Header name (default X-API-Key)" value={p.authHeaderName} onChange={e => setP({ ...p, authHeaderName: e.target.value })} aria-label="API key header name" />}
      <input className="input" type="password" autoComplete="off" placeholder={p.authMethod === 'BASIC' ? 'username:password (stored encrypted)' : p.authMethod === 'NONE' ? 'No credential needed' : 'API key (stored encrypted, shown masked afterwards)'} disabled={p.authMethod === 'NONE'} value={p.credential} onChange={e => setP({ ...p, credential: e.target.value })} aria-label="API key" />
      <button className="btn">Add provider</button></form>
    {rows.map(r => <section key={r.id} className="card space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{r.name}</strong> <span className="text-sm text-muted">{r.baseUrl}</span>
      <p className="text-xs text-muted">Key: {r.credential ?? 'none'} · health: {r.healthStatus.toLowerCase()} · {r.enabled ? 'enabled' : 'disabled'}</p></div>
      <div className="flex gap-3 text-sm"><button className="underline" onClick={() => act(() => post(`/v1/admin/providers/${r.id}/health-check`, {}), 'Reachability checked.')}>Check reachability</button>
        <button className="underline" onClick={() => act(() => post(`/v1/admin/providers/${r.id}`, { enabled: !r.enabled }, 'PATCH'))}>{r.enabled ? 'Disable' : 'Enable'}</button>
        <button className="underline" onClick={() => { const c = prompt('New API key (replaces the stored one)'); if (c) act(() => post(`/v1/admin/providers/${r.id}`, { credential: c }, 'PATCH')); }}>Replace key</button></div></div>
      <ul className="space-y-1 text-sm">{r.models.map((x: any) => <li key={x.id} className="rounded-lg border border-line p-2">{x.capability} · {x.modelKey} · {usd(x.unitCostMicroUsd)} {x.pricingUnit.toLowerCase().replace(/_/g, ' ')} · quality {x.quality}
        <span className="ml-2">{x.pricingVerifiedAt ? '✓ price verified' : '⚠ price unverified'}</span>
        <span className="ml-3 space-x-3">{!x.pricingVerifiedAt && <button className="underline" onClick={() => act(() => post(`/v1/admin/models/${x.id}/verify-pricing`, {}), 'Pricing marked verified.')}>I verified this price</button>}
          <button className="underline" onClick={() => act(() => post(`/v1/admin/models/${x.id}`, { enabled: !x.enabled }, 'PATCH'))}>{x.enabled ? 'Disable' : 'Enable'}</button></span></li>)}</ul></section>)}
    {rows.length > 0 && <form className="card space-y-3" onSubmit={e => { e.preventDefault(); const csv = (s: string) => s.split(',').map(v => v.trim()).filter(Boolean);
      act(() => post(`/v1/admin/providers/${m.providerId}/models`, { modelKey: m.modelKey, capability: m.capability, modes: csv(m.modes), languages: csv(m.languages), maxDurationSec: +m.maxDurationSec, aspectRatios: csv(m.aspectRatios), pricingUnit: m.pricingUnit, unitCostMicroUsd: Math.round(parseFloat(m.usd) * 1_000_000), quality: +m.quality })); }}>
      <h2 className="font-semibold">Add model</h2>
      <select className="input" value={m.providerId} onChange={e => setM({ ...m, providerId: e.target.value })} aria-label="Provider">{rows.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      <input className="input" placeholder="Model key (as in provider docs)" required value={m.modelKey} onChange={e => setM({ ...m, modelKey: e.target.value })} aria-label="Model key" />
      <div className="grid grid-cols-2 gap-3"><select className="input" value={m.capability} onChange={e => setM({ ...m, capability: e.target.value })} aria-label="Capability">{CAPS.map(c => <option key={c}>{c}</option>)}</select>
        <select className="input" value={m.pricingUnit} onChange={e => setM({ ...m, pricingUnit: e.target.value })} aria-label="Pricing unit">{UNITS.map(c => <option key={c}>{c}</option>)}</select></div>
      <input className="input" placeholder="Modes, comma separated" value={m.modes} onChange={e => setM({ ...m, modes: e.target.value })} aria-label="Modes" />
      <input className="input" placeholder="Documented languages, comma separated" value={m.languages} onChange={e => setM({ ...m, languages: e.target.value })} aria-label="Languages" />
      <input className="input" placeholder="Aspect ratios e.g. 9:16,16:9" value={m.aspectRatios} onChange={e => setM({ ...m, aspectRatios: e.target.value })} aria-label="Aspect ratios" />
      <div className="grid grid-cols-3 gap-3"><input className="input" type="number" min={1} value={m.maxDurationSec} onChange={e => setM({ ...m, maxDurationSec: +e.target.value })} aria-label="Max seconds per job" />
        <input className="input" type="number" step="any" min={0} required placeholder="USD per unit" value={m.usd} onChange={e => setM({ ...m, usd: e.target.value })} aria-label="USD per unit" />
        <input className="input" type="number" min={1} max={10} value={m.quality} onChange={e => setM({ ...m, quality: +e.target.value })} aria-label="Quality 1 to 10" /></div>
      <button className="btn">Add model</button></form>}
    {msg && <p role="status" className="text-sm">{msg}</p>}</div>);
}
