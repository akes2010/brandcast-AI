'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Alert, PageHeader } from '@/components/ui';
import { Icon } from '@/components/icons';

type Option = { id: string; label: string; baseUrl: string; defaultModel: string };
type Info = {
  configured: boolean;
  source: 'database' | 'environment' | 'none';
  effective: { provider: string; baseUrl: string; model: string } | null;
  saved: { provider: string; model: string | null; baseUrl: string | null; hasKey: boolean; credential: string | null; enabled: boolean } | null;
  environment: { provider: string; baseUrl: string; model: string } | null;
  options: Option[];
};

export default function AdminAi() {
  const [info, setInfo] = useState<Info | null>(null);
  const [denied, setDenied] = useState(false);
  const [provider, setProvider] = useState('OPENAI');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<Info>('/v1/admin/ai');
      setInfo(r);
      const src = r.saved ?? r.effective;
      if (src) {
        setProvider(src.provider);
        setModel((r.saved?.model ?? r.effective?.model) ?? '');
        setBaseUrl((r.saved?.baseUrl ?? (r.effective?.provider === src.provider ? r.effective?.baseUrl : '')) ?? '');
      } else if (r.options[0]) {
        setProvider(r.options[0].id);
      }
    } catch (e: any) {
      if (/forbidden|unauthor/i.test(e.message)) setDenied(true);
      else setMsg({ ok: false, t: e.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const option = info?.options.find(o => o.id === provider);
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); if (ok) setMsg({ ok: true, t: ok }); await load(); }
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
      <PageHeader title="AI setup" subtitle="Connect any AI writer. Save a key here, or add it to .env. BrandCast picks the vendor and model automatically." icon="sparkles" />

      {msg && <div className="mb-5"><Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <form className="card space-y-4" onSubmit={e => {
          e.preventDefault();
          act(() => post('/v1/admin/ai', {
            provider,
            model: model.trim() || undefined,
            baseUrl: baseUrl.trim() || undefined,
            apiKey: apiKey.trim() || undefined,
          }, 'PUT').then(() => setApiKey('')), 'AI setup saved.');
        }}>
          <div>
            <h2 className="font-semibold">AI writer connection</h2>
            <p className="mt-0.5 text-sm text-muted">The key is encrypted at rest and shown only as a mask. Leave the model blank to use the vendor default.</p>
          </div>

          <div>
            <label htmlFor="ai-provider" className="label">Provider</label>
            <select id="ai-provider" className="input" value={provider} onChange={e => {
              setProvider(e.target.value); setModel(''); setBaseUrl('');
            }}>
              {(info?.options ?? [{ id: 'OPENAI', label: 'OpenAI' }, { id: 'ANTHROPIC', label: 'Anthropic (Claude)' }, { id: 'GEMINI', label: 'Google Gemini' }, { id: 'OPENAI_COMPATIBLE', label: 'OpenAI-compatible (custom URL)' }]).map(o => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
            <p className="hint">Works with OpenAI, Anthropic, Gemini, Groq, OpenRouter, Ollama and any OpenAI-compatible gateway.</p>
          </div>

          <div>
            <label htmlFor="ai-base" className="label">Base URL <span className="font-normal text-muted">({provider === 'OPENAI_COMPATIBLE' ? 'required' : 'optional'})</span></label>
            <input id="ai-base" className="input" type="url" placeholder={option?.baseUrl || 'https://your-gateway.example.com/v1'}
              value={baseUrl} onChange={e => setBaseUrl(e.target.value)} />
            <p className="hint">HTTPS only. Leave blank to use the provider default.</p>
          </div>

          <div>
            <label htmlFor="ai-model" className="label">Model <span className="font-normal text-muted">(optional)</span></label>
            <input id="ai-model" className="input" placeholder={option?.defaultModel || 'Model name from the provider'}
              value={model} onChange={e => setModel(e.target.value)} />
          </div>

          <div>
            <label htmlFor="ai-key" className="label">API key</label>
            <input id="ai-key" className="input" type="password" autoComplete="off"
              placeholder={info?.saved?.hasKey ? `Saved: ${info.saved.credential} (type to replace)` : 'Paste the token from your AI provider'}
              value={apiKey} onChange={e => setApiKey(e.target.value)} />
            <p className="hint">{info?.saved?.hasKey ? 'Leave blank to keep the saved key.' : 'You can also set LLM_API_KEY or a vendor key such as OPENAI_API_KEY in .env.'}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> Working…</> : <><Icon name="check" className="h-4 w-4" /> Save setup</>}</button>
            <button type="button" className="btn-secondary" disabled={busy || !info?.configured}
              onClick={() => act(async () => {
                const r = await post('/v1/admin/ai/test', {});
                if (r.ok) setMsg({ ok: true, t: `Connection works. ${r.provider} / ${r.model} replied "${r.reply}" in ${r.latencyMs} ms.` });
                else throw new Error(r.error || 'Connection test failed.');
              })}>
              <Icon name="play" className="h-4 w-4" /> Test connection
            </button>
            {info?.saved?.hasKey && (
              <button type="button" className="btn-ghost" disabled={busy}
                onClick={() => act(async () => { await post('/v1/admin/ai/key', {}, 'DELETE'); setApiKey(''); }, 'Saved key removed.')}>
                <Icon name="trash" className="h-4 w-4" /> Remove saved key
              </button>
            )}
          </div>
        </form>

        <section className="space-y-4" aria-label="AI status">
          <div className="card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Current status</h2>
              {!info ? <span className="skeleton h-6 w-24" /> : (
                <span className={`badge ${info.configured ? 'badge-ok' : 'badge-muted'}`}>{info.configured ? 'configured' : 'not configured'}</span>
              )}
            </div>
            {!info ? (
              <div className="space-y-2"><div className="skeleton h-5 w-full" /><div className="skeleton h-5 w-2/3" /></div>
            ) : info.configured && info.effective ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-muted">Source</dt><dd className="font-medium">{info.source === 'database' ? 'Admin setup (this server)' : '.env settings'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Vendor</dt><dd className="font-medium">{info.options.find(o => o.id === info.effective!.provider)?.label ?? info.effective.provider}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Model</dt><dd className="truncate font-medium">{info.effective.model}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Endpoint</dt><dd className="truncate font-medium">{info.effective.baseUrl}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Key</dt><dd className="font-medium">{info.saved?.credential ?? 'from .env'}</dd></div>
              </dl>
            ) : (
              <p className="text-sm text-muted">No AI key yet. Save one on the left, or set <code className="rounded bg-surface2 px-1">LLM_API_KEY</code> or a vendor key such as <code className="rounded bg-surface2 px-1">OPENAI_API_KEY</code> in <code className="rounded bg-surface2 px-1">.env</code>. Then run a test.</p>
            )}
          </div>

          <div className="card space-y-2 text-sm text-muted">
            <h2 className="font-semibold text-fg">Automatic .env detection</h2>
            <p>BrandCast reads these keys in order and picks the vendor from the key name or prefix:</p>
            <ul className="list-inside list-disc space-y-1">
              <li><code>LLM_API_KEY</code> (with optional <code>LLM_MODEL</code>, <code>LLM_BASE_URL</code>, <code>LLM_PROVIDER</code>)</li>
              <li><code>ANTHROPIC_API_KEY</code>, <code>OPENAI_API_KEY</code>, <code>GEMINI_API_KEY</code> or <code>GOOGLE_API_KEY</code></li>
              <li><code>GROQ_API_KEY</code>, <code>OPENROUTER_API_KEY</code></li>
            </ul>
            <p>A key saved on this page takes priority over <code>.env</code>. Remove it to return to <code>.env</code>.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
