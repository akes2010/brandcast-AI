'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
const FORMATS: Record<string, [string, number, number]> = { SOLO_DIRECT: ['Solo presenter', 1, 0], TWO_PRESENTERS: ['Two presenters', 2, 0], INTERVIEW_1_1: ['Interview: 1 host, 1 guest', 1, 1], INTERVIEW_1_2: ['Interview: 1 host, 2 guests', 1, 2], INTERVIEW_2_1: ['Interview: 2 hosts, 1 guest', 2, 1], INTERVIEW_2_2: ['Interview: 2 hosts, 2 guests', 2, 2], PRODUCT_DEMO: ['Product demonstration', 1, 0], AD_NARRATION: ['Advertisement narration', 1, 0], ROUNDTABLE: ['Roundtable', 1, 1], EDUCATIONAL: ['Educational', 1, 0] };
const CONTROLS = ['humour', 'seriousness', 'depth', 'energy', 'formality', 'promotion'];
function Studio() {
  const q = useSearchParams(); const project = q.get('project'); const org = useOrg();
  const [format, setFormat] = useState('INTERVIEW_1_1'); const [names, setNames] = useState('Ada, Tunde'); const [dur, setDur] = useState(30); const [cta, setCta] = useState('');
  const [controls, setControls] = useState<Record<string, number>>(Object.fromEntries(CONTROLS.map(c => [c, 50])));
  const [data, setData] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const run = async (fn: () => Promise<any>) => { setBusy(true); setMsg(''); try { await fn(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const open = (id: string) => call<any>(`/v1/scripts/${id}`).then(setData);
  const [, h, g] = FORMATS[format]; const ppl = names.split(',').map(s => s.trim()).filter(Boolean);
  const generate = () => run(async () => { const r = await call<any>(`/v1/projects/${project}/scripts`, { method: 'POST', body: JSON.stringify({ format, hosts: ppl.slice(0, h), guests: ppl.slice(h, h + g), language: q.get('lang') || 'en-NG', durationSec: dur, controls, callToAction: cta || undefined }) }); await open(r.scriptId); });
  useEffect(() => { if (org && project) call<any[]>(`/v1/projects/${project}/scripts`).then(l => l[0] && open(l[0].id)).catch(() => {}); }, [org, project]); // eslint-disable-line
  if (!org || !project) return <p className="p-6 text-muted">Loading…</p>;
  const lines: any[] = data?.version?.lines ?? []; const warns: any[] = data?.version?.warnings ?? []; const sid = data?.script?.id;
  return (<div className="mx-auto max-w-3xl space-y-5 p-5"><Link href="/dashboard/projects" className="text-sm underline">← Projects</Link><h1 className="text-2xl font-bold">Script studio</h1>
    <section className="card space-y-3"><h2 className="font-semibold">New script</h2>
      <label className="block text-sm">Format<select className="input mt-1" value={format} onChange={e => setFormat(e.target.value)}>{Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
      <label className="block text-sm">Presenter names ({h} host{h > 1 ? 's' : ''}{g ? `, ${g} guest${g > 1 ? 's' : ''}` : ''}, comma separated)<input className="input mt-1" value={names} onChange={e => setNames(e.target.value)} /></label>
      <label className="block text-sm">Length<select className="input mt-1" value={dur} onChange={e => setDur(+e.target.value)}>{[15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map(d => <option key={d} value={d}>{d} seconds</option>)}</select></label>
      <label className="block text-sm">Call to action (optional)<input className="input mt-1" value={cta} onChange={e => setCta(e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-3">{CONTROLS.map(c => <label key={c} className="block text-sm capitalize">{c}: {controls[c]}<input className="mt-1 w-full" type="range" min={0} max={100} value={controls[c]} onChange={e => setControls({ ...controls, [c]: +e.target.value })} /></label>)}</div>
      <button className="btn" disabled={busy || ppl.length < h + g} onClick={generate}>{busy ? 'Working…' : 'Generate script'}</button>
      <p className="text-sm text-muted">Text only. No paid video generation happens here.</p></section>
    {msg && <p role="alert" className="text-sm text-red-500">{msg}</p>}
    {data && <section className="card space-y-3"><h2 className="font-semibold">Version {data.version.version} · {data.script.status.toLowerCase()}</h2>
      {warns.length > 0 && <ul className="rounded-lg border border-line p-3 text-sm" aria-label="Warnings">{warns.map((w, i) => <li key={i}>⚠ {w.line !== undefined ? `Line ${w.line + 1}: ` : ''}{w.message}</li>)}</ul>}
      <ol className="space-y-3">{lines.map((l, i) => <li key={`${data.version.version}-${i}`}><strong className="text-sm">{l.speaker}</strong>
        <textarea className="input mt-1" rows={2} defaultValue={l.text} aria-label={`Line ${i + 1} by ${l.speaker}`} onBlur={e => e.target.value !== l.text && run(async () => { await call(`/v1/scripts/${sid}/lines/${i}`, { method: 'PATCH', body: JSON.stringify({ text: e.target.value }) }); await open(sid); })} />
        {l.direction && <p className="text-xs text-muted">Direction: {l.direction}</p>}
        <button className="mt-1 text-sm underline" disabled={busy} onClick={() => run(async () => { await call(`/v1/scripts/${sid}/lines/${i}/regenerate`, { method: 'POST', body: '{}' }); await open(sid); })}>Rewrite this line</button></li>)}</ol>
      <button className="btn" disabled={busy || data.script.status === 'APPROVED'} onClick={() => run(async () => { await call(`/v1/scripts/${sid}/approve`, { method: 'POST', body: JSON.stringify({ versionId: data.version.id }) }); await open(sid); })}>{data.script.status === 'APPROVED' ? 'Approved' : 'Approve script'}</button>
      {data.script.status === 'APPROVED' && <Link className="btn ml-2" href={`/dashboard/production?script=${sid}`}>Produce video</Link>}
      {data.script.status === 'APPROVED' && <Link className="btn ml-2" href={`/dashboard/clips?script=${sid}`}>Clips and exports</Link>}</section>}
  </div>);
}
export default function Page() { return <Suspense fallback={<p className="p-6">Loading…</p>}><Studio /></Suspense>; }
