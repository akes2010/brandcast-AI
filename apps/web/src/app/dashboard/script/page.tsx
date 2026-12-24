'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
import { Alert, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { Icon } from '@/components/icons';

const FORMATS: Record<string, [string, number, number]> = { SOLO_DIRECT: ['Solo presenter', 1, 0], TWO_PRESENTERS: ['Two presenters', 2, 0], INTERVIEW_1_1: ['Interview: 1 host, 1 guest', 1, 1], INTERVIEW_1_2: ['Interview: 1 host, 2 guests', 1, 2], INTERVIEW_2_1: ['Interview: 2 hosts, 1 guest', 2, 1], INTERVIEW_2_2: ['Interview: 2 hosts, 2 guests', 2, 2], PRODUCT_DEMO: ['Product demonstration', 1, 0], AD_NARRATION: ['Advertisement narration', 1, 0], ROUNDTABLE: ['Roundtable', 1, 1], EDUCATIONAL: ['Educational', 1, 0] };
const CONTROLS = ['humour', 'seriousness', 'depth', 'energy', 'formality', 'promotion'];
const SPEAKER_COLORS = ['bg-indigo-500', 'bg-fuchsia-500', 'bg-sky-500', 'bg-emerald-500', 'bg-amber-500'];

function Studio() {
  const q = useSearchParams();
  const project = q.get('project');
  const org = useOrg();
  const [format, setFormat] = useState('INTERVIEW_1_1');
  const [names, setNames] = useState('Ada, Tunde');
  const [dur, setDur] = useState(30);
  const [cta, setCta] = useState('');
  const [controls, setControls] = useState<Record<string, number>>(Object.fromEntries(CONTROLS.map(c => [c, 50])));
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const call = useCallback(<T,>(p: string, init: RequestInit = {}) => api<T>(p, { ...init, orgId: org!.id }), [org]);
  const run = async (fn: () => Promise<any>) => { setBusy(true); setMsg(''); try { await fn(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const open = (id: string) => call<any>(`/v1/scripts/${id}`).then(setData);
  const [, h, g] = FORMATS[format];
  const ppl = names.split(',').map(s => s.trim()).filter(Boolean);
  const generate = () => run(async () => {
    const r = await call<any>(`/v1/projects/${project}/scripts`, { method: 'POST', body: JSON.stringify({ format, hosts: ppl.slice(0, h), guests: ppl.slice(h, h + g), language: q.get('lang') || 'en-NG', durationSec: dur, controls, callToAction: cta || undefined }) });
    await open(r.scriptId);
  });
  useEffect(() => { if (org && project) call<any[]>(`/v1/projects/${project}/scripts`).then(l => l[0] && open(l[0].id)).catch(() => {}); }, [org, project]); // eslint-disable-line

  if (!org) return <div className="flex justify-center py-24"><span className="spinner-brand" /></div>;
  if (!project) return <EmptyState icon="wand" title="Pick a project first" body="The script studio works inside a project. Choose one to start writing."
    action={<Link href="/dashboard/projects" className="btn">Go to projects <Icon name="arrow-right" className="h-4 w-4" /></Link>} />;

  const lines: any[] = data?.version?.lines ?? [];
  const warns: any[] = data?.version?.warnings ?? [];
  const sid = data?.script?.id;
  const speakers = Array.from(new Set(lines.map((l: any) => l.speaker)));
  const colorOf = (s: string) => SPEAKER_COLORS[Math.max(0, speakers.indexOf(s)) % SPEAKER_COLORS.length];
  const approved = data?.script?.status === 'APPROVED';

  return (
    <div className="bc-page">
      <PageHeader title="Script studio" subtitle="Write an on-brand conversation from your approved facts." icon="wand"
        actions={<Link href="/dashboard/projects" className="btn-secondary"><Icon name="arrow-left" className="h-4 w-4" /> Projects</Link>} />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <section className="card h-fit space-y-4" aria-label="Script settings">
          <div>
            <h2 className="font-semibold">New script</h2>
            <p className="mt-0.5 text-sm text-muted">Text only. No paid video generation happens here.</p>
          </div>
          <div>
            <label htmlFor="s-format" className="label">Format</label>
            <select id="s-format" className="input" value={format} onChange={e => setFormat(e.target.value)}>
              {Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="s-names" className="label">Presenter names <span className="font-normal text-muted">({h} host{h > 1 ? 's' : ''}{g ? `, ${g} guest${g > 1 ? 's' : ''}` : ''})</span></label>
            <input id="s-names" className="input" value={names} onChange={e => setNames(e.target.value)} placeholder="Ada, Tunde" />
            <p className="hint">Separate names with commas.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="s-dur" className="label">Length</label>
              <select id="s-dur" className="input" value={dur} onChange={e => setDur(+e.target.value)}>
                {[15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map(d => <option key={d} value={d}>{d} seconds</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="s-cta" className="label">Call to action</label>
              <input id="s-cta" className="input" placeholder="Optional" value={cta} onChange={e => setCta(e.target.value)} />
            </div>
          </div>
          <fieldset>
            <legend className="label">Tone controls</legend>
            <div className="space-y-3">
              {CONTROLS.map(c => (
                <label key={c} className="block text-xs font-medium capitalize text-muted">
                  <span className="flex justify-between"><span>{c}</span><span className="font-semibold text-brand">{controls[c]}</span></span>
                  <input className="mt-1.5 w-full" type="range" min={0} max={100} value={controls[c]} onChange={e => setControls({ ...controls, [c]: +e.target.value })} aria-label={c} />
                </label>
              ))}
            </div>
          </fieldset>
          {msg && <Alert>{msg}</Alert>}
          <button className="btn w-full" disabled={busy || ppl.length < h + g} onClick={generate}>
            {busy ? <><span className="spinner" aria-hidden="true" /> Working…</> : <><Icon name="sparkles" className="h-4 w-4" /> Generate script</>}
          </button>
        </section>

        <section className="min-w-0" aria-label="Script result">
          {!data ? (
            <div className="card flex flex-col items-center justify-center gap-3 py-16 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/10 text-brand bc-float"><Icon name="wand" className="h-7 w-7" /></span>
              <p className="font-semibold">No script yet</p>
              <p className="max-w-sm text-sm text-muted">Set your format and names on the left, then press <strong>Generate script</strong>. Your draft appears here.</p>
            </div>
          ) : (
            <div className="card space-y-4 bc-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <h2 className="text-lg font-semibold">Version {data.version.version}</h2>
                  <p className="text-sm text-muted">{lines.length} line{lines.length === 1 ? '' : 's'} · {FORMATS[data.script?.config?.format]?.[0] ?? 'Conversation'}</p>
                </div>
                <StatusBadge state={data.script.status} />
              </div>

              {warns.length > 0 && (
                <Alert kind="info">
                  <p className="mb-1 font-semibold">Review notes</p>
                  <ul className="list-inside list-disc space-y-0.5">
                    {warns.map((w, i) => <li key={i}>{w.line !== undefined ? `Line ${w.line + 1}: ` : ''}{w.message}</li>)}
                  </ul>
                </Alert>
              )}

              <ol className="space-y-3">
                {lines.map((l, i) => (
                  <li key={`${data.version.version}-${i}`} className={`rounded-2xl border border-line p-3.5 bc-fade-up bc-delay-${Math.min(i + 1, 6)} ${approved ? 'bg-surface2/40' : ''}`}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ${colorOf(l.speaker)}`}>{i + 1}</span>
                        {l.speaker}
                      </span>
                      {!approved && (
                        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => run(async () => { await call(`/v1/scripts/${sid}/lines/${i}/regenerate`, { method: 'POST', body: '{}' }); await open(sid); })}>
                          <Icon name="refresh" className="h-3.5 w-3.5" /> Rewrite
                        </button>
                      )}
                    </div>
                    <textarea className="input" rows={2} defaultValue={l.text} readOnly={approved} aria-label={`Line ${i + 1} by ${l.speaker}`}
                      onBlur={e => e.target.value !== l.text && run(async () => { await call(`/v1/scripts/${sid}/lines/${i}`, { method: 'PATCH', body: JSON.stringify({ text: e.target.value }) }); await open(sid); })} />
                    {l.direction && <p className="mt-1.5 text-xs text-muted"><span className="font-semibold">Direction:</span> {l.direction}</p>}
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                {approved ? (
                  <>
                    <span className="badge badge-ok mr-1"><Icon name="check" className="h-3 w-3" /> Approved</span>
                    <Link className="btn" href={`/dashboard/production?script=${sid}`}><Icon name="play" className="h-4 w-4" /> Produce video</Link>
                    <Link className="btn-secondary" href={`/dashboard/clips?script=${sid}`}><Icon name="film" className="h-4 w-4" /> Clips and exports</Link>
                  </>
                ) : (
                  <button className="btn" disabled={busy || !lines.length} onClick={() => run(async () => { await call(`/v1/scripts/${sid}/approve`, { method: 'POST', body: JSON.stringify({ versionId: data.version.id }) }); await open(sid); })}>
                    <Icon name="check" className="h-4 w-4" /> Approve script
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="flex justify-center py-24"><span className="spinner-brand" /></div>}><Studio /></Suspense>;
}
