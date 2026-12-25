export const SKINS = [
  { id: 'aurora', name: 'Aurora', hint: 'Indigo and violet', from: '#6366f1', to: '#a855f7' },
  { id: 'sunset', name: 'Sunset', hint: 'Orange and pink', from: '#f97316', to: '#db2777' },
  { id: 'ocean', name: 'Ocean', hint: 'Cyan and blue', from: '#0891b2', to: '#2563eb' },
  { id: 'forest', name: 'Forest', hint: 'Green and teal', from: '#10b981', to: '#059669' },
  { id: 'rose', name: 'Rose', hint: 'Rose and fuchsia', from: '#f43f5e', to: '#c026d3' },
] as const;

export type SkinId = (typeof SKINS)[number]['id'];

export function isSkinId(value: string): value is SkinId {
  return SKINS.some(s => s.id === value);
}

export function applySkin(id: SkinId) {
  if (id === 'aurora') delete document.documentElement.dataset.skin;
  else document.documentElement.dataset.skin = id;
  try { localStorage.setItem('bc_skin', id); } catch {}
}
