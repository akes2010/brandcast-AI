import { Line } from '../scripts/validate';
export interface ClipCandidate { lineStart: number; lineEnd: number; estSec: number; score: number; reasons: string[]; text: string }
const WPS = 2.5; const dur = (l: Line) => Math.max(1.2, l.text.split(/\s+/).length / WPS) + (l.pauseMs ?? 0) / 1000;
const CTA = /\b(contact|call|visit|order|buy|get started|sign up|message us|whatsapp|book|try)\b/i;
const BENEFIT = /\b(save|faster|reduce|improv|benefit|help|easier|cheaper|grow|increase)\w*/i;
const DANGLING = /^(it|that|this|they|those|these|he|she|and|but|so)\b/i;

/** Heuristic candidates from whole lines only, so no sentence is ever cut. A language model can re-rank these later. */
export function proposeClips(lines: Line[], targetSec: number, count = 3): ClipCandidate[] {
  const cands: ClipCandidate[] = [];
  for (let i = 0; i < lines.length; i++) {
    let sum = 0;
    for (let j = i; j < lines.length; j++) {
      sum += dur(lines[j]); if (sum > targetSec * 1.15) break;
      if (sum < targetSec * 0.85) continue;
      const reasons: string[] = []; let score = 0; const first = lines[i], last = lines[j];
      if (/\?\s*$/.test(first.text)) { score += 2; reasons.push('Opens with a question'); }
      if (lines.slice(i, j).some((l, k) => /\?\s*$/.test(l.text) && lines[i + k + 1].speaker !== l.speaker)) { score += 1; reasons.push('Contains a question and its answer'); }
      if (CTA.test(last.text)) { score += 2; reasons.push('Ends with a call to action'); }
      if (lines.slice(i, j + 1).some(l => BENEFIT.test(l.text))) { score += 1; reasons.push('Mentions a benefit'); }
      if (i > 0 && /\?\s*$/.test(lines[i - 1].text) && !/\?\s*$/.test(first.text)) { score -= 2; reasons.push('Starts with an answer whose question is outside the clip'); }
      if (DANGLING.test(first.text.trim())) { score -= 1; reasons.push('Opening may lack context'); }
      cands.push({ lineStart: i, lineEnd: j, estSec: Math.round(sum * 10) / 10, score, reasons, text: lines.slice(i, j + 1).map(l => `${l.speaker}: ${l.text}`).join('\n') });
    }
  }
  cands.sort((a, b) => b.score - a.score || a.lineStart - b.lineStart);
  const picked: ClipCandidate[] = [];
  for (const c of cands) { if (picked.length >= count) break; if (picked.every(p => c.lineEnd < p.lineStart || c.lineStart > p.lineEnd)) picked.push(c); }
  return picked.sort((a, b) => a.lineStart - b.lineStart);
}
