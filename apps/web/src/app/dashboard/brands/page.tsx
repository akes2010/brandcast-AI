'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, EmptyState, PageHeader } from '@/components/ui';
import { Icon } from '@/components/icons';

export default function Brands() {
  const org = useOrg();
  const [brands, setBrands] = useState<any[] | null>(null);
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [markets, setMarkets] = useState('Nigeria');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { if (org) setBrands(await api('/v1/brands', { orgId: org.id })); }, [org]);
  useEffect(() => { load().catch(e => setErr(e.message)); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      await api('/v1/brands', { method: 'POST', orgId: org!.id, body: JSON.stringify({ name, website: website || undefined, targetMarkets: markets.split(',').map(s => s.trim()).filter(Boolean) }) });
      setName(''); setWebsite('');
      await load();
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;
  const hues = ['from-indigo-500 to-violet-500', 'from-fuchsia-500 to-pink-500', 'from-sky-500 to-indigo-500', 'from-emerald-500 to-teal-500', 'from-amber-500 to-orange-500'];

  return (
    <div className="bc-page">
      <PageHeader title="Brands" subtitle="Save your brand story, products, and approved facts in one place." icon="brand" />

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <form onSubmit={create} className="card h-fit space-y-4">
          <div>
            <h2 className="font-semibold">Add a brand</h2>
            <p className="mt-0.5 text-sm text-muted">You can add facts and documents after you save it.</p>
          </div>
          <div>
            <label htmlFor="brand-name" className="label">Brand name</label>
            <input id="brand-name" className="input" required placeholder="e.g. Acme Foods" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="brand-site" className="label">Website <span className="font-normal text-muted">(optional)</span></label>
            <input id="brand-site" className="input" type="url" placeholder="https://acme.com" value={website} onChange={e => setWebsite(e.target.value)} />
          </div>
          <div>
            <label htmlFor="brand-markets" className="label">Target markets</label>
            <input id="brand-markets" className="input" placeholder="Nigeria, Ghana" value={markets} onChange={e => setMarkets(e.target.value)} />
            <p className="hint">Separate markets with commas.</p>
          </div>
          {err && <Alert>{err}</Alert>}
          <button className="btn w-full" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Saving…</> : <><Icon name="plus" className="h-4 w-4" /> Add brand</>}</button>
        </form>

        <section aria-label="Your brands">
          {!brands ? (
            <div className="space-y-3"><div className="skeleton h-28 w-full" /><div className="skeleton h-28 w-full" /></div>
          ) : brands.length === 0 ? (
            <EmptyState icon="brand" title="No brands yet" body="Add your first brand on the left. Then add approved facts so scripts stay accurate." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {brands.map((b, i) => (
                <li key={b.id} className={`bc-fade-up bc-delay-${Math.min(i + 1, 6)}`}>
                  <Link href={`/dashboard/brands/detail?id=${b.id}`} className="card card-hover group flex h-full flex-col">
                    <div className="flex items-start gap-3">
                      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${hues[i % hues.length]} text-lg font-bold text-white shadow-md`}>
                        {(b.name || '?').slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold group-hover:text-brand">{b.name}</p>
                        <p className="truncate text-sm text-muted">{b.website ?? 'No website'}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {(b.targetMarkets ?? []).slice(0, 3).map((m: string) => <span key={m} className="badge badge-muted normal-case">{m}</span>)}
                      {(b.targetMarkets ?? []).length === 0 && <span className="text-xs text-muted">No markets set</span>}
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand">
                      Open brand <Icon name="arrow-right" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
