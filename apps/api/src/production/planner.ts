import { Line, estimateSeconds } from '../scripts/validate';
export interface Scene { index: number; speakers: string[]; text: string; lineStart: number; lineEnd: number; estSec: number; chars: number }
/** Groups consecutive lines into scenes no longer than maxSceneSec (a single longer line becomes its own scene). Never splits a line mid-sentence. */
export function planScenes(lines: Line[], maxSceneSec = 10): Scene[] {
  const scenes: Scene[] = []; let cur: Line[] = []; let start = 0;
  const flush = (end: number) => { if (!cur.length) return;
    scenes.push({ index: scenes.length, speakers: [...new Set(cur.map(l => l.speaker))], text: cur.map(l => `${l.speaker}: ${l.text}`).join('\n'), lineStart: start, lineEnd: end, estSec: Math.max(3, estimateSeconds(cur)), chars: cur.reduce((n, l) => n + l.text.length, 0) }); cur = []; };
  lines.forEach((l, i) => { if (cur.length && estimateSeconds([...cur, l]) > maxSceneSec) { flush(i - 1); start = i; } cur.push(l); });
  flush(lines.length - 1); return scenes;
}
