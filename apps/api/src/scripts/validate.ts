import { z } from 'zod';
export const lineSchema = z.object({ speaker: z.string().min(1).max(60), text: z.string().trim().min(1).max(1200),
  direction: z.string().max(300).optional(), pauseMs: z.number().int().min(0).max(5000).optional() });
export type Line = z.infer<typeof lineSchema>;
export interface Warning { code: string; line?: number; message: string }

const WPM = 150; // conversational pace; real timing comes from the voice provider later
export const estimateSeconds = (lines: Line[]) =>
  Math.round(lines.reduce((n, l) => n + l.text.split(/\s+/).length, 0) / WPM * 60 + lines.reduce((n, l) => n + (l.pauseMs ?? 0), 0) / 1000);

/** Extracts the JSON array from model output (tolerates code fences), then validates every line. */
export function parseLines(raw: string): Line[] {
  const m = raw.match(/\[[\s\S]*\]/);
  if (!m) throw new Error('MODEL_OUTPUT_NOT_JSON');
  return z.array(lineSchema).min(1).max(400).parse(JSON.parse(m[0]));
}
const numbersIn = (s: string) => (s.match(/\d[\d,.]*%?/g) ?? []).map(n => n.replace(/[,.]$/, ''));

/** Non-blocking quality gates. Numbers not found in approved facts are flagged as possibly invented. */
export function checkScript(lines: Line[], roster: string[], durationSec: number, approvedFacts: string[]): Warning[] {
  const w: Warning[] = []; const known = new Set(roster.map(r => r.toLowerCase())); const factText = approvedFacts.join(' ');
  lines.forEach((l, i) => {
    if (!known.has(l.speaker.toLowerCase())) w.push({ code: 'UNKNOWN_SPEAKER', line: i, message: `Speaker "${l.speaker}" is not in the roster` });
    for (const n of numbersIn(l.text)) if (!factText.includes(n)) w.push({ code: 'UNSUPPORTED_NUMBER', line: i, message: `"${n}" is not in your approved facts. Verify or remove.` });
    if (i > 0 && lines[i - 1].speaker === l.speaker && roster.length > 1) w.push({ code: 'SAME_SPEAKER_TWICE', line: i, message: 'Consecutive lines by the same speaker' });
  });
  const est = estimateSeconds(lines);
  if (est > durationSec * 1.15) w.push({ code: 'TOO_LONG', message: `Estimated ${est}s exceeds the ${durationSec}s target` });
  if (est < durationSec * 0.7) w.push({ code: 'TOO_SHORT', message: `Estimated ${est}s is well under the ${durationSec}s target` });
  return w;
}
