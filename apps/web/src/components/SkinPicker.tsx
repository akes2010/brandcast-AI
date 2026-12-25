'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';
import { SKINS, applySkin, isSkinId, type SkinId } from '@/lib/skins';

export default function SkinPicker({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [skin, setSkin] = useState<SkinId>('aurora');
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = document.documentElement.dataset.skin ?? '';
    if (isSkinId(saved)) setSkin(saved);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  function pick(id: SkinId) {
    applySkin(id);
    setSkin(id);
    setOpen(false);
  }

  const current = SKINS.find(s => s.id === skin) ?? SKINS[0];

  return (
    <div ref={wrap} className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen(v => !v)} aria-label={`Choose colour skin. Current: ${current.name}`} aria-haspopup="true" aria-expanded={open} title="Colour skin"
        className="btn-ghost btn-icon">
        <Icon name="palette" />
      </button>
      {open && (
        <div className="bc-pop absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-surface p-2 shadow-2xl" role="group" aria-label="Colour skins">
          <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Colour skin</p>
          <div className="space-y-0.5">
            {SKINS.map(s => {
              const on = s.id === skin;
              return (
                <button key={s.id} type="button" onClick={() => pick(s.id)} aria-pressed={on}
                  className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors ${on ? 'bg-surface2' : 'hover:bg-surface2/70'}`}>
                  <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                    style={{ backgroundImage: `linear-gradient(135deg, ${s.from}, ${s.to})` }}>
                    {on && <Icon name="check" className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{s.name}</span>
                    <span className="block truncate text-xs text-muted">{s.hint}</span>
                  </span>
                  {on && <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
