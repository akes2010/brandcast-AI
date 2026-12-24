export const PRESETS = {
  VERTICAL_9_16: { label: 'TikTok / Reels / Shorts', w: 1080, h: 1920, ratio: '9:16', safeBottomPct: 20 },
  LANDSCAPE_16_9: { label: 'YouTube / LinkedIn', w: 1920, h: 1080, ratio: '16:9', safeBottomPct: 8 },
  SQUARE_1_1: { label: 'Square feed', w: 1080, h: 1080, ratio: '1:1', safeBottomPct: 8 },
  PORTRAIT_4_5: { label: 'Instagram / Facebook feed', w: 1080, h: 1350, ratio: '4:5', safeBottomPct: 12 },
} as const;
export type PresetKey = keyof typeof PRESETS;
export const QUALITIES = { low: { scale: 0.5, crf: 30, label: 'Low bandwidth' }, standard: { scale: 1, crf: 24, label: 'Standard' } } as const;
export type Quality = keyof typeof QUALITIES;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);   // h264 needs even dimensions
export function sizeFor(p: PresetKey, q: Quality) { const s = QUALITIES[q].scale; return { w: even(PRESETS[p].w * s), h: even(PRESETS[p].h * s) }; }
/** Caption bottom margin in libass units (default 288-line script space), keeping text clear of platform UI. */
export const captionMarginV = (p: PresetKey) => Math.round((PRESETS[p].safeBottomPct / 100) * 288);
