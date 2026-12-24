'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { Icon } from '@/components/icons';

const LANGS: [string, string][] = [['en', 'English'], ['en-NG', 'Nigerian English'], ['pcm', 'Nigerian Pidgin'], ['yo', 'Yoruba'], ['ig', 'Igbo'], ['ha', 'Hausa'], ['fr', 'French']];
const blank = { brandId: '', name: '', objective: 'Brand awareness', audience: '', market: 'Nigeria', language: 'en-NG' };

export default function Projects() {
  const org = useOrg();
  const [projects, setProjects] = useState<any[] | null>(null);
  const [brands, setBrands] = useState<any[]>([]);
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!org) return;
    const [p, b] = await Promise.all([api<any[]>('/v1/projects', { orgId: org.id }), api<any[]>('/v1/brands', { orgId: org.id })]);
    setProjects(p); setBrands(b);
    setF(x => ({ ...x, brandId: x.brandId || b[0]?.id || '' }));
  }, [org]);
  useEffect(() => { load().catch(e => setErr(e.message)); }, [load]);

  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      await api('/v1/projects', { method: 'POST', orgId: org!.id, body: JSON.stringify(f) });
      setF({ ...blank, brandId: f.brandId });
      await load();
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;
  const brandName = (id: string) => brands.find(b => b.id === id)?.name ?? 'Brand';

  return (
    <div className="bc-page">
      <PageHeader title="Projects" subtitle="A project holds the goal, audience, and market for one campaign." icon="folder" />

      {brands.length === 0 && projects !== null ? (
        <EmptyState icon="brand" title="Create a brand first" body="Projects need a brand. Add your brand, then come back to start a project."
          action={<Link href="/dashboard/brands" className="btn">Go to brands <Icon name="arrow-right" className="h-4 w-4" /></Link>} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <form onSubmit={create} className="card h-fit space-y-4">
            <div>
              <h2 className="font-semibold">New project</h2>
              <p className="mt-0.5 text-sm text-muted">Set the brief. You can write a script after this.</p>
            </div>
            <div>
              <label htmlFor="p-brand" className="label">Brand</label>
              <select id="p-brand" className="input" value={f.brandId} onChange={set('brandId')}>
                {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="p-name" className="label">Project name</label>
              <input id="p-name" className="input" required placeholder="e.g. Launch campaign" value={f.name} onChange={set('name')} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="p-objective" className="label">Objective</label>
                <input id="p-objective" className="input" required value={f.objective} onChange={set('objective')} />
              </div>
              <div>
                <label htmlFor="p-market" className="label">Market</label>
                <input id="p-market" className="input" required value={f.market} onChange={set('market')} />
              </div>
            </div>
            <div>
              <label htmlFor="p-audience" className="label">Audience</label>
              <input id="p-audience" className="input" required placeholder="e.g. Busy small business owners" value={f.audience} onChange={set('audience')} />
            </div>
            <div>
              <label htmlFor="p-lang" className="label">Spoken language</label>
              <select id="p-lang" className="input" value={f.language} onChange={set('language')}>
                {LANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
            </div>
            {err && <Alert>{err}</Alert>}
            <button className="btn w-full" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Creating…</> : <><Icon name="plus" className="h-4 w-4" /> Create project</>}</button>
          </form>

          <section aria-label="Your projects">
            {!projects ? (
              <div className="space-y-3"><div className="skeleton h-24 w-full" /><div className="skeleton h-24 w-full" /></div>
            ) : projects.length === 0 ? (
              <EmptyState icon="folder" title="No projects yet" body="Create your first project on the left to start writing scripts." />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {projects.map((p, i) => (
                  <li key={p.id} className={`bc-fade-up bc-delay-${Math.min(i + 1, 6)}`}>
                    <Link href={`/dashboard/script?project=${p.id}&lang=${p.language}`} className="card card-hover group flex h-full flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand"><Icon name="folder" className="h-[18px] w-[18px]" /></span>
                        <StatusBadge state={p.status} />
                      </div>
                      <p className="mt-3 font-semibold group-hover:text-brand">{p.name}</p>
                      <p className="mt-1 text-sm text-muted">{p.objective}</p>
                      <dl className="mt-3 space-y-1 text-xs text-muted">
                        <div className="flex gap-1.5"><dt className="font-medium text-fg/70">Brand:</dt><dd className="truncate">{brandName(p.brandId)}</dd></div>
                        <div className="flex gap-1.5"><dt className="font-medium text-fg/70">Market:</dt><dd className="truncate">{p.market}</dd></div>
                        <div className="flex gap-1.5"><dt className="font-medium text-fg/70">Language:</dt><dd className="truncate">{LANGS.find(l => l[0] === p.language)?.[1] ?? p.language}</dd></div>
                      </dl>
                      <span className="mt-auto pt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand">
                        Open script studio <Icon name="arrow-right" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
