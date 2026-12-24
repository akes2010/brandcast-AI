'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/useOrg';
export default function Presenters() {
  const org = useOrg(); const [rows, setRows] = useState<any[]>([]); const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', language: 'en-NG', accent: '', tone: '', voiceId: '', consentConfirmed: false });
  const load = useCallback(async () => { if (org) setRows(await api('/v1/presenters', { orgId: org.id })); }, [org]);
  useEffect(() => { load().catch(e => setErr(e.message)); }, [load]);
  async function add(e: React.FormEvent) { e.preventDefault(); setErr(''); try { await api('/v1/presenters', { method: 'POST', orgId: org!.id, body: JSON.stringify({ ...f, accent: f.accent || undefined, tone: f.tone || undefined, voiceId: f.voiceId || undefined }) }); setF({ ...f, name: '', voiceId: '', consentConfirmed: false }); await load(); } catch (x: any) { setErr(x.message); } }
  if (!org) return <p className="p-6 text-muted">Loading…</p>;
  return (<div className="mx-auto max-w-3xl p-5"><Link href="/dashboard" className="text-sm underline">← Dashboard</Link><h1 className="mt-2 text-2xl font-bold">Presenters</h1>
    <p className="mt-1 text-sm text-muted">Profiles are saved for reuse. Applying them to generated video comes with the first real avatar provider.</p>
    <form onSubmit={add} className="card mt-4 space-y-3">
      <input className="input" required placeholder="Display name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} aria-label="Display name" />
      <select className="input" value={f.language} onChange={e => setF({ ...f, language: e.target.value })} aria-label="Language">{[['en', 'English'], ['en-NG', 'Nigerian English'], ['pcm', 'Nigerian Pidgin'], ['yo', 'Yoruba'], ['ig', 'Igbo'], ['ha', 'Hausa'], ['fr', 'French']].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      <input className="input" placeholder="Accent or style (optional)" value={f.accent} onChange={e => setF({ ...f, accent: e.target.value })} aria-label="Accent" />
      <input className="input" placeholder="Tone and personality (optional)" value={f.tone} onChange={e => setF({ ...f, tone: e.target.value })} aria-label="Tone" />
      <input className="input" placeholder="Voice ID from your voice provider (optional)" value={f.voiceId} onChange={e => setF({ ...f, voiceId: e.target.value })} aria-label="Voice ID" />
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={f.consentConfirmed} onChange={e => setF({ ...f, consentConfirmed: e.target.checked })} />I am authorised to use any voice or likeness referenced here.</label>
      <button className="btn">Save presenter</button>{err && <p role="alert" className="text-sm text-red-500">{err}</p>}</form>
    <ul className="mt-4 space-y-2">{rows.map(r => <li key={r.id} className="card text-sm"><strong>{r.name}</strong> · {r.language}{r.accent ? ` · ${r.accent}` : ''}{r.voiceId ? ' · voice set' : ''}</li>)}</ul></div>);
}
