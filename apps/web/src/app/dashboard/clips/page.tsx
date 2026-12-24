'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { Icon } from '@/components/icons';

const PRESETS: [string, string, string][] = [
  ['VERTICAL_9_16', '9:16', 'TikTok · Reels · Shorts'],
  ['LANDSCAPE_16_9', '16:9', 'YouTube · LinkedIn'],
  ['SQUARE_1_1', '1:1', 'Square posts'],
  ['PORTRAIT_4_5', '4:5', 'Instagram · Facebook feed'],
];

function Share({ renderId, org, onDone }: { renderId: string; org: string; onDone: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [conns, setConns] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ platform: 'YOUTUBE', connectionId: '', title: '', description: '', hashtags: '', privacy: 'private', scheduledAt: '', aiDisclosure: true });
  useEffect(() => { if (open) { api<any[]>('/v1/social/platforms', { orgId: org }).then(setPlatforms); api<any[]>('/v1/social/connections', { orgId: org }).then(setConns); } }, [open, org]);
  const mine = conns.filter(c => c.platform === f.platform && c.status === 'ACTIVE');

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r: any = await api('/v1/social/publish', { method: 'POST', orgId: org, body: JSON.stringify({ renderJobId: renderId, platform: f.platform, connectionId: f.connectionId || undefined, title: f.title, description: f.description, hashtags: f.hashtags.split(/[\s,]+/).filter(Boolean), privacy: f.privacy, aiDisclosure: f.aiDisclosure, scheduledAt: f.scheduledAt ? new Date(f.scheduledAt).toISOString() : undefined }) });
      setOpen(false);
      onDone(r.note ?? (r.mode === 'DIRECT' ? 'Queued for publishing. Track it on the social page.' : 'Manual package ready on the social page.'));
    } catch (x: any) { onDone(x.message); } finally { setBusy(false); }
  }

  if (!open) return <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(true)}><Icon name="share" className="h-3.5 w-3.5" /> Share</button>;
  return (
    <form onSubmit={go} className="mt-3 w-full space-y-3 rounded-2xl border border-line bg-surface2/50 p-4 bc-fade-up">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">Share this export</p>
        <button type="button" className="btn-ghost btn-icon !min-h-[32px] !min-w-[32px] !p-0" onClick={() => setOpen(false)} aria-label="Close share form"><Icon name="close" className="h-4 w-4" /></button>
      </div>
      <div>
        <label htmlFor={`sh-platform-${renderId}`} className="label">Platform</label>
        <select id={`sh-platform-${renderId}`} className="input" value={f.platform} onChange={e => setF({ ...f, platform: e.target.value, connectionId: '' })}>
          {platforms.map(p => <option key={p.key} value={p.key}>{p.label}{p.directPublishBuilt ? '' : ' (manual package)'}</option>)}
        </select>
      </div>
      {mine.length > 0 && (
        <div>
          <label htmlFor={`sh-conn-${renderId}`} className="label">Account</label>
          <select id={`sh-conn-${renderId}`} className="input" value={f.connectionId} onChange={e => setF({ ...f, connectionId: e.target.value })}>
            <option value="">No account (manual package)</option>
            {mine.map(c => <option key={c.id} value={c.id}>{c.accountName}</option>)}
          </select>
        </div>
      )}
      <div>
        <label htmlFor={`sh-title-${renderId}`} className="label">Title</label>
        <input id={`sh-title-${renderId}`} className="input" required maxLength={100} placeholder="Post title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
      </div>
      <div>
        <label htmlFor={`sh-cap-${renderId}`} className="label">Caption</label>
        <textarea id={`sh-cap-${renderId}`} className="input" rows={3} placeholder="Write a caption…" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} />
      </div>
      <div>
        <label htmlFor={`sh-tags-${renderId}`} className="label">Hashtags</label>
        <input id={`sh-tags-${renderId}`} className="input" placeholder="Separated by spaces" value={f.hashtags} onChange={e => setF({ ...f, hashtags: e.target.value })} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`sh-priv-${renderId}`} className="label">Visibility</label>
          <select id={`sh-priv-${renderId}`} className="input" value={f.privacy} onChange={e => setF({ ...f, privacy: e.target.value })}>
            <option value="private">Private</option><option value="unlisted">Unlisted</option><option value="public">Public</option>
          </select>
        </div>
        <div>
          <label htmlFor={`sh-when-${renderId}`} className="label">Schedule <span className="font-normal text-muted">(optional)</span></label>
          <input id={`sh-when-${renderId}`} className="input" type="datetime-local" value={f.scheduledAt} onChange={e => setF({ ...f, scheduledAt: e.target.value })} />
        </div>
      </div>
      <label className="flex items-start gap-2.5 text-sm">
        <input className="mt-0.5" type="checkbox" checked={f.aiDisclosure} onChange={e => setF({ ...f, aiDisclosure: e.target.checked })} />
        <span>Add a "created with AI" line to the caption</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Submitting…</> : 'Submit'}</button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Close</button>
      </div>
    </form>
  );
}

function Clips() {
  const script = useSearchParams().get('script');
  const org = useOrg();
  const [dur, setDur] = useState(30);
  const [preset, setPreset] = useState('VERTICAL_9_16');
  const [quality, setQuality] = useState('low');
  const [color, setColor] = useState('#1e1b4b');
  const [clips, setClips] = useState<any[]>([]);
  const [note, setNote] = useState('');
  const [renders, setRenders] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const refresh = useCallback(() => call<any[]>(`/v1/scripts/${script}/renders`).then(setRenders).catch(() => {}), [call, script]);
  useEffect(() => { if (!org || !script) return; refresh(); const t = setInterval(refresh, 3000); return () => clearInterval(t); }, [org, script, refresh]);

  const run = async (fn: () => Promise<any>) => { setBusy(true); setMsg(''); try { await fn(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const render = (a?: number, b?: number) => run(async () => { await call(`/v1/scripts/${script}/renders`, { method: 'POST', body: JSON.stringify({ preset, quality, brandColor: color, lineStart: a, lineEnd: b }) }); await refresh(); });

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;
  if (!script) return <EmptyState icon="film" title="Choose an approved script first" body="Clips and exports come from an approved script. Approve one, then come back here."
    action={<Link href="/dashboard/projects" className="btn">Go to projects <Icon name="arrow-right" className="h-4 w-4" /></Link>} />;

  return (
    <div className="bc-page">
      <PageHeader title="Clips and exports" subtitle="Export the full script or cut short clips for social." icon="film"
        actions={<Link href="/dashboard/projects" className="btn-secondary"><Icon name="arrow-left" className="h-4 w-4" /> Projects</Link>} />

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <section className="card h-fit space-y-4" aria-label="Export settings">
          <div>
            <h2 className="font-semibold">Export settings</h2>
            <p className="mt-0.5 text-sm text-muted">Pick a format, quality, and brand colour.</p>
          </div>
          <fieldset>
            <legend className="label">Format</legend>
            <div className="grid grid-cols-2 gap-2">
              {PRESETS.map(([k, ratio, use]) => (
                <button key={k} type="button" onClick={() => setPreset(k)} aria-pressed={preset === k}
                  className={`rounded-xl border p-3 text-left transition-all ${preset === k ? 'border-brand bg-brand/10 shadow-sm' : 'border-line hover:border-brand/40'}`}>
                  <span className="block font-semibold">{ratio}</span>
                  <span className="mt-0.5 block text-[11px] leading-tight text-muted">{use}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="c-quality" className="label">Quality</label>
              <select id="c-quality" className="input" value={quality} onChange={e => setQuality(e.target.value)}>
                <option value="low">Low (smaller)</option><option value="standard">Standard</option>
              </select>
            </div>
            <div>
              <label htmlFor="c-color" className="label">Background colour</label>
              <input id="c-color" className="input !p-1.5" type="color" value={color} onChange={e => setColor(e.target.value)} />
            </div>
          </div>
          <button className="btn w-full" disabled={busy} onClick={() => render()}>
            {busy ? <><span className="spinner" aria-hidden="true" /> Working…</> : <><Icon name="download" className="h-4 w-4" /> Export full script</>}
          </button>
          <div className="rounded-2xl border border-line bg-surface2/50 p-3.5">
            <p className="text-sm font-semibold">Short clips</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select className="input !w-auto" value={dur} onChange={e => setDur(+e.target.value)} aria-label="Clip length">
                {[15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map(d => <option key={d} value={d}>{d}s clips</option>)}
              </select>
              <button className="btn-secondary" disabled={busy} onClick={() => run(async () => { const r: any = await call(`/v1/scripts/${script}/clips/propose`, { method: 'POST', body: JSON.stringify({ durationSec: dur, count: 3 }) }); setClips(r.clips); setNote(r.note); })}>
                <Icon name="sparkles" className="h-4 w-4" /> Suggest clips
              </button>
            </div>
          </div>
          {msg && <Alert>{msg}</Alert>}
          <p className="text-xs leading-relaxed text-muted">Exports use a branded title card with captions and silent audio. Real presenter footage arrives with a connected video provider. Caption timing is estimated.</p>
        </section>

        <section className="min-w-0 space-y-6">
          {clips.length > 0 && (
            <div className="card bc-fade-up">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">Suggested clips</h2>
                <span className="badge badge-muted">{clips.length} ideas</span>
              </div>
              {note && <p className="mt-2 text-sm text-muted">{note}</p>}
              <div className="mt-4 space-y-3">
                {clips.map((c, i) => (
                  <div key={i} className={`rounded-2xl border border-line p-4 text-sm bc-fade-up bc-delay-${Math.min(i + 1, 6)}`}>
                    <p className="whitespace-pre-line leading-relaxed">{c.text}</p>
                    <p className="mt-2 text-xs text-muted">About {c.estSec}s · {c.reasons.join(' · ') || 'No strong signals'}</p>
                    <button className="btn-secondary btn-sm mt-3" disabled={busy} onClick={() => render(c.lineStart, c.lineEnd)}>
                      <Icon name="film" className="h-3.5 w-3.5" /> Render this clip
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Exports</h2>
              {renders.length > 0 && <span className="text-xs text-muted">Updates every 3 seconds</span>}
            </div>
            {renders.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Nothing exported yet. Use the controls on the left to make your first export.</p>
            ) : (
              <ul className="mt-3 space-y-3 text-sm">
                {renders.map(r => (
                  <li key={r.id} className="rounded-2xl border border-line p-4 bc-fade-in">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold capitalize">{r.preset.replace(/_/g, ' ').toLowerCase()}</span>
                        <span className="text-xs text-muted">lines {r.lineStart + 1}–{r.lineEnd + 1}</span>
                        <StatusBadge state={r.state} />
                      </div>
                      {r.state === 'SUCCEEDED' && (
                        <div className="flex flex-wrap items-center gap-2">
                          {[['videoAssetId', 'Video'], ['captionAssetId', 'Captions'], ['thumbAssetId', 'Thumbnail']].map(([k, n]) => (
                            <a key={k} className="btn-secondary btn-sm" href={`/api/v1/assets/${r[k]}/download`}><Icon name="download" className="h-3.5 w-3.5" /> {n}</a>
                          ))}
                          <Share renderId={r.id} org={org.id} onDone={setMsg} />
                        </div>
                      )}
                    </div>
                    {r.error && <p className="mt-2 text-xs text-danger">{r.error}</p>}
                    {r.state === 'FAILED' && r.error && <Alert>{r.error}</Alert>}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">Download links need your signed-in session. Label AI-generated media where platforms require it.</p>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex justify-center py-24"><span className="spinner-brand" /></div>}><Clips /></Suspense>;
}
