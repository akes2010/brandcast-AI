'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, EmptyState, PageHeader } from '@/components/ui';
import { Icon } from '@/components/icons';

const LANGS: [string, string][] = [['en', 'English'], ['en-NG', 'Nigerian English'], ['pcm', 'Nigerian Pidgin'], ['yo', 'Yoruba'], ['ig', 'Igbo'], ['ha', 'Hausa'], ['fr', 'French']];

export default function Presenters() {
  const org = useOrg();
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', language: 'en-NG', accent: '', tone: '', voiceId: '', consentConfirmed: false });

  const load = useCallback(async () => { if (org) setRows(await api('/v1/presenters', { orgId: org.id })); }, [org]);
  useEffect(() => { load().catch(e => setErr(e.message)); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      await api('/v1/presenters', { method: 'POST', orgId: org!.id, body: JSON.stringify({ ...f, accent: f.accent || undefined, tone: f.tone || undefined, voiceId: f.voiceId || undefined }) });
      setF({ ...f, name: '', accent: '', tone: '', voiceId: '', consentConfirmed: false });
      await load();
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm('Delete this presenter profile?')) return;
    try { await api(`/v1/presenters/${id}`, { method: 'DELETE', orgId: org!.id }); await load(); }
    catch (x: any) { setErr(x.message); }
  }

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;

  return (
    <div className="bc-page">
      <PageHeader title="Presenters" subtitle="Save host profiles for reuse. Applying them to video comes with the first real avatar provider." icon="mic" />

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <form onSubmit={add} className="card h-fit space-y-4">
          <div>
            <h2 className="font-semibold">New presenter</h2>
            <p className="mt-0.5 text-sm text-muted">Add a name and style. Voice ID is optional.</p>
          </div>
          <div>
            <label htmlFor="pr-name" className="label">Display name</label>
            <input id="pr-name" className="input" required placeholder="e.g. Ada" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="pr-lang" className="label">Language</label>
            <select id="pr-lang" className="input" value={f.language} onChange={e => setF({ ...f, language: e.target.value })}>
              {LANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pr-accent" className="label">Accent or style</label>
              <input id="pr-accent" className="input" placeholder="Optional" value={f.accent} onChange={e => setF({ ...f, accent: e.target.value })} />
            </div>
            <div>
              <label htmlFor="pr-tone" className="label">Tone</label>
              <input id="pr-tone" className="input" placeholder="Optional" value={f.tone} onChange={e => setF({ ...f, tone: e.target.value })} />
            </div>
          </div>
          <div>
            <label htmlFor="pr-voice" className="label">Voice ID <span className="font-normal text-muted">(optional)</span></label>
            <input id="pr-voice" className="input" placeholder="From your voice provider" value={f.voiceId} onChange={e => setF({ ...f, voiceId: e.target.value })} />
          </div>
          <label className="flex items-start gap-2.5 rounded-xl border border-line bg-surface2/50 p-3 text-sm">
            <input className="mt-0.5" type="checkbox" required checked={f.consentConfirmed} onChange={e => setF({ ...f, consentConfirmed: e.target.checked })} />
            <span>I am authorised to use any voice or likeness referenced here.</span>
          </label>
          {err && <Alert>{err}</Alert>}
          <button className="btn w-full" disabled={busy || !f.consentConfirmed}>{busy ? <><span className="spinner" aria-hidden="true" /> Saving…</> : <><Icon name="plus" className="h-4 w-4" /> Save presenter</>}</button>
        </form>

        <section aria-label="Saved presenters">
          {!rows ? (
            <div className="space-y-3"><div className="skeleton h-24 w-full" /><div className="skeleton h-24 w-full" /></div>
          ) : rows.length === 0 ? (
            <EmptyState icon="mic" title="No presenters yet" body="Save a host profile on the left. You can reuse it across scripts and projects." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {rows.map((r, i) => (
                <li key={r.id} className={`card card-hover bc-fade-up bc-delay-${Math.min(i + 1, 6)}`}>
                  <div className="flex items-start gap-3">
                    <span className="brand-gradient flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-md">
                      {(r.name || '?').slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{r.name}</p>
                      <p className="text-sm text-muted">{LANGS.find(l => l[0] === r.language)?.[1] ?? r.language}</p>
                    </div>
                    <button type="button" onClick={() => remove(r.id)} className="btn-ghost btn-icon !min-h-[34px] !min-w-[34px] !p-0 text-muted hover:!text-danger" aria-label={`Delete ${r.name}`} title="Delete presenter">
                      <Icon name="trash" className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {r.accent && <span className="badge badge-muted normal-case">{r.accent}</span>}
                    {r.tone && <span className="badge badge-muted normal-case">{r.tone}</span>}
                    {r.voiceId ? <span className="badge badge-ok">Voice set</span> : <span className="badge badge-muted">Voice later</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
