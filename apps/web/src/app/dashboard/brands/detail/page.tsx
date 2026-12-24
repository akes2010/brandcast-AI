'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
const CATS = ['COMPANY_OVERVIEW','PRODUCT','AUDIENCE','CUSTOMER_PROBLEM','BENEFIT','INTENDED_USE','LIMITATION','DIFFERENTIATOR','FAQ','APPROVED_CLAIM','PRICING','DISTRIBUTION','TONE','CALL_TO_ACTION'];
const label = (c: string) => c.replace(/_/g, ' ').toLowerCase();

function Detail() {
  const id = useSearchParams().get('id'); const org = useOrg();
  const [brand, setBrand] = useState<any>(null); const [facts, setFacts] = useState<any[]>([]); const [docs, setDocs] = useState<any[]>([]); const [ready, setReady] = useState<any>(null);
  const [cat, setCat] = useState(CATS[0]); const [stmt, setStmt] = useState(''); const [url, setUrl] = useState(''); const [paste, setPaste] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const load = useCallback(async () => {
    if (!org || !id) return;
    const [b, f, r, d] = await Promise.all([call(`/v1/brands/${id}`), call<any[]>(`/v1/brands/${id}/facts`), call(`/v1/brands/${id}/readiness`), call<any[]>(`/v1/brands/${id}/documents`)]);
    setBrand(b); setFacts(f); setReady(r); setDocs(d);
  }, [org, id, call]);
  useEffect(() => { load().catch(e => setMsg(e.message)); }, [load]);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); setMsg(''); try { await fn(); setMsg(ok); await load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  if (!brand) return <p className="p-6 text-muted">{msg || 'Loading…'}</p>;
  return (<div className="mx-auto max-w-3xl space-y-6 p-5">
    <Link href="/dashboard/brands" className="text-sm underline">← Brands</Link>
    <h1 className="text-2xl font-bold">{brand.name}</h1>
    {ready && <section className="card" aria-live="polite"><h2 className="font-semibold">Brand brief {ready.ready ? 'is ready' : 'needs more information'}</h2>
      {!ready.ready && <p className="mt-1 text-sm text-muted">Missing approved facts: {ready.missingEssential.map(label).join(', ')}</p>}
      {ready.pendingReview > 0 && <p className="text-sm">{ready.pendingReview} proposed fact(s) awaiting your review.</p>}</section>}
    <section className="card space-y-3"><h2 className="font-semibold">Add knowledge</h2>
      <div className="flex gap-2"><input className="input" type="url" placeholder="https://yourbrand.com/about" value={url} onChange={e => setUrl(e.target.value)} aria-label="Page URL" />
        <button className="btn" onClick={() => run(() => call(`/v1/brands/${id}/documents/url`, { method: 'POST', body: JSON.stringify({ url }) }), 'Page imported.')}>Import</button></div>
      <textarea className="input" rows={4} placeholder="Or paste product or company text" value={paste} onChange={e => setPaste(e.target.value)} aria-label="Pasted text" />
      <button className="btn" onClick={() => run(() => call(`/v1/brands/${id}/documents/paste`, { method: 'POST', body: JSON.stringify({ title: 'Pasted text', text: paste }) }), 'Text saved.')}>Save pasted text</button>
      {docs.length > 0 && <ul className="space-y-2">{docs.map(d => <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm"><span><strong>{d.title}</strong><span className="block text-xs text-muted">{d.source.toLowerCase()} · {new Date(d.createdAt).toLocaleDateString()}</span></span>
        <button className="underline" disabled={busy} onClick={() => run(() => call(`/v1/brands/${id}/documents/${d.id}/extract-facts`, { method: 'POST', body: '{}' }), 'Candidate facts added. Review them below.')}>Extract facts</button></li>)}</ul>}
      <p className="text-sm text-muted">Add facts yourself below, or extract candidate facts from a saved document for review.</p></section>
    <section className="card space-y-3"><h2 className="font-semibold">Facts</h2>
      <div className="flex flex-col gap-2 sm:flex-row"><select className="input sm:w-56" value={cat} onChange={e => setCat(e.target.value)} aria-label="Category">{CATS.map(c => <option key={c} value={c}>{label(c)}</option>)}</select>
        <input className="input" placeholder="Statement you can stand behind" value={stmt} onChange={e => setStmt(e.target.value)} aria-label="Fact statement" />
        <button className="btn" onClick={() => run(async () => { await call(`/v1/brands/${id}/facts`, { method: 'POST', body: JSON.stringify({ category: cat, statement: stmt }) }); setStmt(''); }, 'Fact added.')}>Add</button></div>
      <ul className="space-y-2">{facts.map(f => <li key={f.id} className="rounded-lg border border-line p-3 text-sm">
        <span className="text-xs uppercase text-muted">{label(f.category)} · {f.status.toLowerCase()}</span><p>{f.statement}</p>
        <div className="mt-2 flex gap-3"><button className="underline" onClick={() => run(() => call(`/v1/facts/${f.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'APPROVED' }) }), 'Approved.')}>Approve</button>
          <button className="underline" onClick={() => run(() => call(`/v1/facts/${f.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'REJECTED' }) }), 'Rejected.')}>Reject</button></div></li>)}</ul></section>
    {msg && <p role="status" className="text-sm">{msg}</p>}
  </div>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Detail /></Suspense>; }
