'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, BackLink, StatusBadge } from '@/components/ui';
import { Icon } from '@/components/icons';

const CATS = ['COMPANY_OVERVIEW', 'PRODUCT', 'AUDIENCE', 'CUSTOMER_PROBLEM', 'BENEFIT', 'INTENDED_USE', 'LIMITATION', 'DIFFERENTIATOR', 'FAQ', 'APPROVED_CLAIM', 'PRICING', 'DISTRIBUTION', 'TONE', 'CALL_TO_ACTION'];
const label = (c: string) => c.replace(/_/g, ' ').toLowerCase();

function Detail() {
  const id = useSearchParams().get('id');
  const org = useOrg();
  const [brand, setBrand] = useState<any>(null);
  const [facts, setFacts] = useState<any[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [ready, setReady] = useState<any>(null);
  const [cat, setCat] = useState(CATS[0]);
  const [stmt, setStmt] = useState('');
  const [url, setUrl] = useState('');
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('ALL');

  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const load = useCallback(async () => {
    if (!org || !id) return;
    const [b, f, r, d] = await Promise.all([call(`/v1/brands/${id}`), call<any[]>(`/v1/brands/${id}/facts`), call(`/v1/brands/${id}/readiness`), call<any[]>(`/v1/brands/${id}/documents`)]);
    setBrand(b); setFacts(f); setReady(r); setDocs(d);
  }, [org, id, call]);
  useEffect(() => { load().catch(e => setMsg({ ok: false, t: e.message })); }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, t: ok }); await load(); }
    catch (e: any) { setMsg({ ok: false, t: e.message }); }
    finally { setBusy(false); }
  };

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;
  if (!brand) return <div className="py-16 text-center text-sm text-muted">{msg?.t || <span className="spinner-brand mx-auto" />}</div>;

  const approved = facts.filter(f => f.status === 'APPROVED').length;
  const proposed = facts.filter(f => f.status === 'PROPOSED').length;
  const shown = filter === 'ALL' ? facts : facts.filter(f => f.status === filter);
  const missing: string[] = ready?.missingEssential ?? [];
  const ringPct = ready?.ready ? 100 : Math.round(((14 - Math.min(14, missing.length)) / 14) * 100);
  const circ = 2 * Math.PI * 34;

  return (
    <div className="bc-page">
      <BackLink href="/dashboard/brands">Brands</BackLink>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="brand-gradient flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-bold text-white shadow-lg shadow-brand/25">{(brand.name || '?').slice(0, 1).toUpperCase()}</span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{brand.name}</h1>
            <p className="text-sm text-muted">{brand.website ?? 'No website'} · {brand.targetMarkets?.join(', ') || 'No markets set'}</p>
          </div>
        </div>
        <Link href="/dashboard/projects" className="btn-secondary"><Icon name="folder" className="h-4 w-4" /> Use in a project</Link>
      </div>

      {msg && <div className="mb-4"><Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert></div>}

      <section className="card mb-6 overflow-hidden">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <div className="relative h-24 w-24 shrink-0" aria-hidden="true">
            <svg viewBox="0 0 80 80" className="h-24 w-24 -rotate-90">
              <circle cx="40" cy="40" r="34" fill="none" stroke="rgb(var(--line))" strokeWidth="8" />
              <circle cx="40" cy="40" r="34" fill="none" stroke={ready?.ready ? 'rgb(var(--ok))' : 'rgb(var(--brand))'} strokeWidth="8" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ - (circ * ringPct) / 100} style={{ transition: 'stroke-dashoffset .8s ease' }} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-lg font-extrabold">{ringPct}%</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">{ready?.ready ? 'Brand brief is ready' : 'Brand brief needs more information'}</h2>
            {ready?.ready ? (
              <p className="mt-1 text-sm text-muted">Scripts for this brand can use your approved facts now.</p>
            ) : (
              <div className="mt-2">
                <p className="text-sm text-muted">Missing approved facts:</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {missing.map((m: string) => <span key={m} className="badge badge-warn normal-case">{label(m)}</span>)}
                </div>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="badge badge-ok">{approved} approved</span>
              {proposed > 0 && <span className="badge badge-warn">{proposed} awaiting review</span>}
              <span className="badge badge-muted">{docs.length} source doc{docs.length === 1 ? '' : 's'}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <section className="card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">Approved facts</h2>
              <p className="text-sm text-muted">Scripts only use facts that are approved here.</p>
            </div>
          </div>

          <div className="mt-4 space-y-3 rounded-2xl border border-line bg-surface2/50 p-3.5">
            <div className="grid gap-3 sm:grid-cols-[170px_1fr]">
              <div>
                <label htmlFor="fact-cat" className="label">Category</label>
                <select id="fact-cat" className="input" value={cat} onChange={e => setCat(e.target.value)}>
                  {CATS.map(c => <option key={c} value={c}>{label(c)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="fact-stmt" className="label">Statement</label>
                <input id="fact-stmt" className="input" placeholder="Something you can stand behind" value={stmt} onChange={e => setStmt(e.target.value)} />
              </div>
            </div>
            <button className="btn w-full sm:w-auto" disabled={busy || !stmt.trim()} onClick={() => run(async () => { await call(`/v1/brands/${id}/facts`, { method: 'POST', body: JSON.stringify({ category: cat, statement: stmt }) }); setStmt(''); }, 'Fact added.')}>
              <Icon name="plus" className="h-4 w-4" /> Add fact
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter facts">
            {['ALL', 'APPROVED', 'PROPOSED', 'REJECTED'].map(f => (
              <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${filter === f ? 'bg-brand text-white' : 'bg-surface2 text-muted hover:text-fg'}`}>
                {f === 'ALL' ? `All (${facts.length})` : `${f.toLowerCase()} (${facts.filter(x => x.status === f).length})`}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <p className="mt-4 text-sm text-muted">{facts.length === 0 ? 'No facts yet. Add a fact above, or extract them from a saved document.' : 'No facts in this filter.'}</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {shown.map(f => (
                <li key={f.id} className="rounded-xl border border-line p-3.5 text-sm bc-fade-in">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-muted normal-case">{label(f.category)}</span>
                    <StatusBadge state={f.status} />
                  </div>
                  <p className="mt-2 leading-relaxed">{f.statement}</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button className="btn-secondary btn-sm" disabled={busy || f.status === 'APPROVED'} onClick={() => run(() => call(`/v1/facts/${f.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'APPROVED' }) }), 'Approved.')}>
                      <Icon name="check" className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button className="btn-ghost btn-sm" disabled={busy || f.status === 'REJECTED'} onClick={() => run(() => call(`/v1/facts/${f.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'REJECTED' }) }), 'Rejected.')}>
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card space-y-4">
          <div>
            <h2 className="font-semibold">Add knowledge</h2>
            <p className="text-sm text-muted">Import a web page or paste text. Then extract candidate facts for review.</p>
          </div>
          <div>
            <label htmlFor="doc-url" className="label">Web page URL</label>
            <div className="flex gap-2">
              <input id="doc-url" className="input" type="url" placeholder="https://yourbrand.com/about" value={url} onChange={e => setUrl(e.target.value)} />
              <button className="btn shrink-0" disabled={busy || !url.trim()} onClick={() => run(() => call(`/v1/brands/${id}/documents/url`, { method: 'POST', body: JSON.stringify({ url }) }), 'Page imported.')}>
                Import
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="doc-paste" className="label">Or paste company or product text</label>
            <textarea id="doc-paste" className="input" rows={4} placeholder="Paste text here…" value={paste} onChange={e => setPaste(e.target.value)} />
            <button className="btn-secondary mt-2 w-full" disabled={busy || !paste.trim()} onClick={() => run(() => call(`/v1/brands/${id}/documents/paste`, { method: 'POST', body: JSON.stringify({ title: 'Pasted text', text: paste }) }), 'Text saved.')}>
              <Icon name="document" className="h-4 w-4" /> Save pasted text
            </button>
          </div>

          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-semibold">Saved documents</h3>
            {docs.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No documents yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {docs.map(d => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{d.title}</span>
                      <span className="block text-xs text-muted">{d.source.toLowerCase()} · {new Date(d.createdAt).toLocaleDateString()}</span>
                    </span>
                    <button className="btn-secondary btn-sm" disabled={busy} onClick={() => run(() => call(`/v1/brands/${id}/documents/${d.id}/extract-facts`, { method: 'POST', body: '{}' }), 'Candidate facts added. Review them on the left.')}>
                      <Icon name="sparkles" className="h-3.5 w-3.5" /> Extract facts
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex justify-center py-24"><span className="spinner-brand" /></div>}><Detail /></Suspense>;
}
