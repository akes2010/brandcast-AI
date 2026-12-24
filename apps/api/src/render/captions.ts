import type { Line } from '../scripts/validate';
export interface Cue { start: number; end: number; text: string }
const WPS = 2.5;   // estimated speech rate; replace with real TTS timings when a speech provider is live

function wrap(text: string, width = 42): string {
  const words = text.split(/\s+/); const rows: string[] = []; let cur = '';
  for (const w of words) { if (cur && (cur + ' ' + w).length > width) { rows.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
  if (cur) rows.push(cur); return rows.join('\n');
}
function chunk(text: string, max = 72): string[] {
  const words = text.split(/\s+/); const out: string[] = []; let cur = '';
  for (const w of words) { if (cur && (cur + ' ' + w).length > max) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
  if (cur) out.push(cur); return out;
}
/** Estimated cue timeline. Cues never overlap and always advance. */
export function buildCues(lines: Line[], opts: { speakerLabels?: boolean } = {}): { cues: Cue[]; totalSec: number } {
  const cues: Cue[] = []; let t = 0.3;
  const multi = new Set(lines.map(l => l.speaker)).size > 1; const label = opts.speakerLabels ?? multi;
  for (const l of lines) {
    const full = label ? `${l.speaker}: ${l.text}` : l.text; const parts = chunk(full); const words = full.split(/\s+/).length; const total = Math.max(1.2, l.text.split(/\s+/).length / WPS);
    for (const p of parts) { const d = Math.max(0.8, total * (p.split(/\s+/).length / words)); cues.push({ start: t, end: t + d, text: wrap(p) }); t += d; }
    t += (l.pauseMs ?? 0) / 1000 + 0.15;
  }
  return { cues, totalSec: Math.round((t + 0.5) * 100) / 100 };
}
const ts = (s: number) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
export const toSrt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n');
