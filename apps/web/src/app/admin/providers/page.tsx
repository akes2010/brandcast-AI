'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Alert, PageHeader } from '@/components/ui';
import { Icon } from '@/components/icons';

const CAPS = ['VIDEO', 'SPEECH', 'AVATAR', 'LIPSYNC', 'BACKGROUND', 'EDIT'];
const UNITS = ['PER_SECOND', 'PER_VIDEO', 'PER_MINUTE', 'PER_1K_CHARS'];
const usd = (micro: number) => `$${(micro / 1_000_000).toFixed(4)}`;

export default function AdminProviders() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [p, setP] = useState({ name: '', baseUrl: 'https://', credential: '', adapterKey: 'generic-http', authMethod: 'BEARER', authHeaderName: '' });
  const [m, setM] = useState({ providerId: '', modelKey: '', capability: 'VIDEO', modes: 'TEXT_TO_VIDEO', languages: 'en', maxDurationSec: 10, aspectRatios: '9:16,16:9', pricingUnit: 'PER_SECOND', usd: '', quality: 5 });

  const load = useCallback(async () => {
    try {
      const r = await api<any[]>('/v1/admin/providers');
      setRows(r);
      setM(x => ({ ...x, providerId: x.providerId || r[0]?.id || '' }));
    } catch (e: any) {
      if (/forbidden|unauthor/i.test(e.message)) setDenied(true);
      else setMsg({ ok: false, t: e.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, ok = 'Saved.') => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, t: ok }); await load(); }
    catch (e: any) { setMsg({ ok: false, t: e.message }); }
    finally { setBusy(false); }
  };
  const post = (path: string, body: object, method = 'POST') => api(path, { method, body: JSON.stringify(body) });

  if (denied) {
    return (
      <div className="card mx-auto max-w-md text-center bc-page">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/10 text-danger"><Icon name="lock" /></span>
        <h1 className="text-lg font-semibold">Administrator access required</h1>
        <p className="mt-1 text-sm text-muted">This page is only for platform administrators.</p>
      </div>
    );
  }

  return (
    <div className="bc-page">
      <PageHeader title="AI providers" subtitle="Enter capabilities and prices exactly as published by each provider. Models stay out of customer routing until you verify their pricing." icon="shield" />

      {msg && <div className="mb-5"><Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6">
          <form className="card space-y-4" onSubmit={e => { e.preventDefault(); act(() => post('/v1/admin/providers', { ...p, credential: p.credential || undefined, authHeaderName: p.authHeaderName || undefined }).then(() => setP({ ...p, name: '', credential: '' }))); }}>
            <div>
              <h2 className="font-semibold">Add provider</h2>
              <p className="mt-0.5 text-sm text-muted">Keys are stored encrypted and shown masked afterwards.</p>
            </div>
            <div>
              <label htmlFor="pv-name" className="label">Name</label>
              <input id="pv-name" className="input" placeholder="e.g. Acme Video API" required value={p.name} onChange={e => setP({ ...p, name: e.target.value })} />
            </div>
            <div>
              <label htmlFor="pv-url" className="label">Base URL</label>
              <input id="pv-url" className="input" type="url" placeholder="https://api.provider.com" required value={p.baseUrl} onChange={e => setP({ ...p, baseUrl: e.target.value })} />
              <p className="hint">HTTPS is required.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pv-adapter" className="label">Adapter</label>
                <select id="pv-adapter" className="input" value={p.adapterKey} onChange={e => setP({ ...p, adapterKey: e.target.value })}>
                  <option value="generic-http">Provider HTTP contract</option>
                  <option value="mock">Mock (demo only)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pv-auth" className="label">Authentication</label>
                <select id="pv-auth" className="input" value={p.authMethod} onChange={e => setP({ ...p, authMethod: e.target.value })}>
                  {['BEARER', 'API_KEY_HEADER', 'BASIC', 'NONE'].map(a => <option key={a} value={a}>{a.replace(/_/g, ' ').toLowerCase()}</option>)}
                </select>
              </div>
            </div>
            {p.authMethod === 'API_KEY_HEADER' && (
              <div>
                <label htmlFor="pv-header" className="label">Header name</label>
                <input id="pv-header" className="input" placeholder="Default X-API-Key" value={p.authHeaderName} onChange={e => setP({ ...p, authHeaderName: e.target.value })} />
              </div>
            )}
            <div>
              <label htmlFor="pv-cred" className="label">Credential</label>
              <input id="pv-cred" className="input" type="password" autoComplete="off" disabled={p.authMethod === 'NONE'}
                placeholder={p.authMethod === 'BASIC' ? 'username:password' : p.authMethod === 'NONE' ? 'No credential needed' : 'API key'}
                value={p.credential} onChange={e => setP({ ...p, credential: e.target.value })} />
            </div>
            <button className="btn w-full" disabled={busy}><Icon name="plus" className="h-4 w-4" /> Add provider</button>
          </form>

          {rows && rows.length > 0 && (
            <form className="card space-y-4" onSubmit={e => {
              e.preventDefault();
              const csv = (s: string) => s.split(',').map(v => v.trim()).filter(Boolean);
              act(() => post(`/v1/admin/providers/${m.providerId}/models`, { modelKey: m.modelKey, capability: m.capability, modes: csv(m.modes), languages: csv(m.languages), maxDurationSec: +m.maxDurationSec, aspectRatios: csv(m.aspectRatios), pricingUnit: m.pricingUnit, unitCostMicroUsd: Math.round(parseFloat(m.usd) * 1_000_000), quality: +m.quality }));
            }}>
              <div>
                <h2 className="font-semibold">Add model</h2>
                <p className="mt-0.5 text-sm text-muted">New models stay unverified until you check the price.</p>
              </div>
              <div>
                <label htmlFor="md-prov" className="label">Provider</label>
                <select id="md-prov" className="input" value={m.providerId} onChange={e => setM({ ...m, providerId: e.target.value })}>
                  {rows.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="md-key" className="label">Model key</label>
                <input id="md-key" className="input" placeholder="As written in provider docs" required value={m.modelKey} onChange={e => setM({ ...m, modelKey: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="md-cap" className="label">Capability</label>
                  <select id="md-cap" className="input" value={m.capability} onChange={e => setM({ ...m, capability: e.target.value })}>
                    {CAPS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="md-unit" className="label">Pricing unit</label>
                  <select id="md-unit" className="input" value={m.pricingUnit} onChange={e => setM({ ...m, pricingUnit: e.target.value })}>
                    {UNITS.map(c => <option key={c} value={c}>{c.replace(/_/g, ' ').toLowerCase()}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="md-modes" className="label">Modes</label>
                <input id="md-modes" className="input" placeholder="Comma separated" value={m.modes} onChange={e => setM({ ...m, modes: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="md-langs" className="label">Documented languages</label>
                  <input id="md-langs" className="input" placeholder="Comma separated" value={m.languages} onChange={e => setM({ ...m, languages: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="md-ratios" className="label">Aspect ratios</label>
                  <input id="md-ratios" className="input" placeholder="9:16,16:9" value={m.aspectRatios} onChange={e => setM({ ...m, aspectRatios: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="md-max" className="label">Max seconds</label>
                  <input id="md-max" className="input" type="number" min={1} value={m.maxDurationSec} onChange={e => setM({ ...m, maxDurationSec: +e.target.value })} />
                </div>
                <div>
                  <label htmlFor="md-usd" className="label">USD per unit</label>
                  <input id="md-usd" className="input" type="number" step="any" min={0} required placeholder="0.05" value={m.usd} onChange={e => setM({ ...m, usd: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="md-q" className="label">Quality (1–10)</label>
                  <input id="md-q" className="input" type="number" min={1} max={10} value={m.quality} onChange={e => setM({ ...m, quality: +e.target.value })} />
                </div>
              </div>
              <button className="btn w-full" disabled={busy}><Icon name="plus" className="h-4 w-4" /> Add model</button>
            </form>
          )}
        </div>

        <section className="space-y-4" aria-label="Providers">
          {!rows ? (
            <div className="space-y-3"><div className="skeleton h-40 w-full" /><div className="skeleton h-40 w-full" /></div>
          ) : rows.length === 0 ? (
            <div className="card py-10 text-center text-sm text-muted">No providers yet. Add one on the left to connect an AI engine.</div>
          ) : rows.map((r, idx) => (
            <article key={r.id} className={`card space-y-4 bc-fade-up bc-delay-${Math.min(idx + 1, 6)}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{r.name}</h2>
                    <span className={`badge ${r.enabled ? 'badge-ok' : 'badge-muted'}`}>{r.enabled ? 'enabled' : 'disabled'}</span>
                    <span className={`badge ${r.healthStatus === 'HEALTHY' ? 'badge-ok' : r.healthStatus === 'ERROR' ? 'badge-danger' : 'badge-muted'}`}>health: {r.healthStatus.toLowerCase()}</span>
                  </div>
                  <p className="mt-1 truncate text-sm text-muted">{r.baseUrl}</p>
                  <p className="mt-0.5 text-xs text-muted">Key: {r.credential ?? 'none'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-secondary btn-sm" disabled={busy} onClick={() => act(() => post(`/v1/admin/providers/${r.id}/health-check`, {}), 'Reachability checked.')}>
                    <Icon name="refresh" className="h-3.5 w-3.5" /> Check reachability
                  </button>
                  <button className="btn-secondary btn-sm" disabled={busy} onClick={() => act(() => post(`/v1/admin/providers/${r.id}`, { enabled: !r.enabled }, 'PATCH'), r.enabled ? 'Provider disabled.' : 'Provider enabled.')}>
                    {r.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button className="btn-secondary btn-sm" onClick={() => { const c = prompt('New API key (replaces the stored one)'); if (c) act(() => post(`/v1/admin/providers/${r.id}`, { credential: c }, 'PATCH'), 'Key replaced.'); }}>
                    Replace key
                  </button>
                </div>
              </div>
              {r.models.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No models yet. Add one below.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {r.models.map((x: any) => (
                    <li key={x.id} className="rounded-xl border border-line p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold">{x.modelKey}</p>
                          <p className="mt-0.5 text-xs text-muted">{x.capability} · {usd(x.unitCostMicroUsd)} {x.pricingUnit.toLowerCase().replace(/_/g, ' ')} · quality {x.quality}</p>
                        </div>
                        <span className={`badge ${x.pricingVerifiedAt ? 'badge-ok' : 'badge-warn'}`}>{x.pricingVerifiedAt ? 'price verified' : 'price unverified'}</span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {!x.pricingVerifiedAt && (
                          <button className="btn-secondary btn-sm" disabled={busy} onClick={() => act(() => post(`/v1/admin/models/${x.id}/verify-pricing`, {}), 'Pricing marked verified.')}>I verified this price</button>
                        )}
                        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(() => post(`/v1/admin/models/${x.id}`, { enabled: !x.enabled }, 'PATCH'), x.enabled ? 'Model disabled.' : 'Model enabled.')}>
                          {x.enabled ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
