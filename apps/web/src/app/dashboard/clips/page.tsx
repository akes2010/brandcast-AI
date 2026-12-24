'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
const PRESETS: [string, string][] = [['VERTICAL_9_16', '9:16 TikTok / Reels / Shorts'], ['LANDSCAPE_16_9', '16:9 YouTube / LinkedIn'], ['SQUARE_1_1', '1:1 Square'], ['PORTRAIT_4_5', '4:5 Instagram / Facebook feed']];
function Share({ renderId, org, onDone }: { renderId: string; org: string; onDone: (m: string) => void }) {
  const [open, setOpen] = useState(false); const [platforms, setPlatforms] = useState<any[]>([]); const [conns, setConns] = useState<any[]>([]);
  const [f, setF] = useState({ platform: 'YOUTUBE', connectionId: '', title: '', description: '', hashtags: '', privacy: 'private', scheduledAt: '', aiDisclosure: true });
  useEffect(() => { if (open) { api<any[]>('/v1/social/platforms', { orgId: org }).then(setPlatforms); api<any[]>('/v1/social/connections', { orgId: org }).then(setConns); } }, [open, org]);
  const mine = conns.filter(c => c.platform === f.platform && c.status === 'ACTIVE');
  async function go(e: React.FormEvent) { e.preventDefault(); try { const r: any = await api('/v1/social/publish', { method: 'POST', orgId: org, body: JSON.stringify({ renderJobId: renderId, platform: f.platform, connectionId: f.connectionId || undefined, title: f.title, description: f.description, hashtags: f.hashtags.split(/[\s,]+/).filter(Boolean), privacy: f.privacy, aiDisclosure: f.aiDisclosure, scheduledAt: f.scheduledAt ? new Date(f.scheduledAt).toISOString() : undefined }) }); setOpen(false); onDone(r.note ?? (r.mode === 'DIRECT' ? 'Queued for publishing. Track it on the social page.' : 'Manual package ready on the social page.')); } catch (x: any) { onDone(x.message); } }
  if (!open) return <button className="underline" onClick={() => setOpen(true)}>Share</button>;
  return (<form onSubmit={go} className="mt-2 w-full space-y-2 rounded-lg border border-line p-3">
    <select className="input" value={f.platform} onChange={e => setF({ ...f, platform: e.target.value, connectionId: '' })} aria-label="Platform">{platforms.map(p => <option key={p.key} value={p.key}>{p.label}{p.directPublishBuilt ? '' : ' (manual package)'}</option>)}</select>
    {mine.length > 0 && <select className="input" value={f.connectionId} onChange={e => setF({ ...f, connectionId: e.target.value })} aria-label="Account"><option value="">No account (manual package)</option>{mine.map(c => <option key={c.id} value={c.id}>{c.accountName}</option>)}</select>}
    <input className="input" required maxLength={100} placeholder="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} aria-label="Title" />
    <textarea className="input" rows={3} placeholder="Caption" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} aria-label="Caption" />
    <input className="input" placeholder="Hashtags, separated by spaces" value={f.hashtags} onChange={e => setF({ ...f, hashtags: e.target.value })} aria-label="Hashtags" />
    <div className="grid grid-cols-2 gap-2"><select className="input" value={f.privacy} onChange={e => setF({ ...f, privacy: e.target.value })} aria-label="Visibility"><option value="private">Private</option><option value="unlisted">Unlisted</option><option value="public">Public</option></select>
      <input className="input" type="datetime-local" value={f.scheduledAt} onChange={e => setF({ ...f, scheduledAt: e.target.value })} aria-label="Schedule (optional)" /></div>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={f.aiDisclosure} onChange={e => setF({ ...f, aiDisclosure: e.target.checked })} />Add "created with AI" line to the caption</label>
    <div className="flex gap-3"><button className="btn">Submit</button><button type="button" className="underline" onClick={() => setOpen(false)}>Close</button></div></form>);
}
function Clips() {
  const script = useSearchParams().get('script'); const org = useOrg();
  const [dur, setDur] = useState(30); const [preset, setPreset] = useState('VERTICAL_9_16'); const [quality, setQuality] = useState('low'); const [color, setColor] = useState('#1e1b4b');
  const [clips, setClips] = useState<any[]>([]); const [note, setNote] = useState(''); const [renders, setRenders] = useState<any[]>([]); const [msg, setMsg] = useState('');
  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const refresh = useCallback(() => call<any[]>(`/v1/scripts/${script}/renders`).then(setRenders).catch(() => {}), [call, script]);
  useEffect(() => { if (!org || !script) return; refresh(); const t = setInterval(refresh, 3000); return () => clearInterval(t); }, [org, script, refresh]);
  const run = async (fn: () => Promise<any>) => { setMsg(''); try { await fn(); } catch (e: any) { setMsg(e.message); } };
  const render = (a?: number, b?: number) => run(async () => { await call(`/v1/scripts/${script}/renders`, { method: 'POST', body: JSON.stringify({ preset, quality, brandColor: color, lineStart: a, lineEnd: b }) }); refresh(); });
  if (!org || !script) return <p className="p-6 text-muted">Loading…</p>;
  return (<div className="mx-auto max-w-3xl space-y-5 p-5"><Link href="/dashboard/projects" className="text-sm underline">← Projects</Link><h1 className="text-2xl font-bold">Clips and exports</h1>
    <section className="card space-y-3"><label className="block text-sm">Format<select className="input mt-1" value={preset} onChange={e => setPreset(e.target.value)}>{PRESETS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="block text-sm">Quality<select className="input mt-1" value={quality} onChange={e => setQuality(e.target.value)}><option value="low">Low bandwidth (smaller file)</option><option value="standard">Standard</option></select></label>
      <label className="block text-sm">Background colour<input className="mt-1 h-11 w-full" type="color" value={color} onChange={e => setColor(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => render()}>Export full script</button>
        <select className="input w-auto" value={dur} onChange={e => setDur(+e.target.value)} aria-label="Clip length">{[15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map(d => <option key={d} value={d}>{d}s clips</option>)}</select>
        <button className="btn" onClick={() => run(async () => { const r: any = await call(`/v1/scripts/${script}/clips/propose`, { method: 'POST', body: JSON.stringify({ durationSec: dur, count: 3 }) }); setClips(r.clips); setNote(r.note); })}>Suggest clips</button></div>
      <p className="text-xs text-muted">Exports use a branded title card with burned-in captions and silent audio. Real presenter footage arrives with a connected video provider. Caption timing is estimated.</p></section>
    {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
    {clips.length > 0 && <section className="card space-y-2"><p className="text-sm text-muted">{note}</p>{clips.map((c, i) => <div key={i} className="rounded-lg border border-line p-3 text-sm"><p className="whitespace-pre-line">{c.text}</p>
      <p className="mt-1 text-xs text-muted">About {c.estSec}s · {c.reasons.join(' · ') || 'No strong signals'}</p><button className="mt-2 underline" onClick={() => render(c.lineStart, c.lineEnd)}>Render this clip</button></div>)}</section>}
    {renders.length > 0 && <section className="card"><h2 className="font-semibold">Exports</h2><ul className="mt-2 space-y-2 text-sm">{renders.map(r => <li key={r.id} className="flex flex-wrap justify-between gap-2"><span>{r.preset.replace(/_/g, ' ').toLowerCase()} · lines {r.lineStart + 1}-{r.lineEnd + 1} · {r.state.toLowerCase()}{r.error ? ` — ${r.error}` : ''}</span>
      {r.state === 'SUCCEEDED' && <span className="space-x-3">{[['videoAssetId', 'Video'], ['captionAssetId', 'Captions'], ['thumbAssetId', 'Thumbnail']].map(([k, n]) => <a key={k} className="underline" href={`/api/v1/assets/${r[k]}/download`}>{n}</a>)}<Share renderId={r.id} org={org.id} onDone={setMsg} /></span>}</li>)}</ul>
      <p className="mt-2 text-xs text-muted">Download links need your signed-in session. Remember to label AI-generated media where platforms require it.</p></section>}</div>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Clips /></Suspense>; }
