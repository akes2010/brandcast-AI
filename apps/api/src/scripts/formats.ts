import { z } from 'zod';
/** hosts/guests = [min,max] allowed. Presenter slots are max 2 hosts + 2 guests. */
export const FORMATS = {
  SOLO_DIRECT: { hosts: [1, 1], guests: [0, 0] }, TWO_PRESENTERS: { hosts: [2, 2], guests: [0, 0] },
  INTERVIEW_1_1: { hosts: [1, 1], guests: [1, 1] }, INTERVIEW_1_2: { hosts: [1, 1], guests: [2, 2] },
  INTERVIEW_2_1: { hosts: [2, 2], guests: [1, 1] }, INTERVIEW_2_2: { hosts: [2, 2], guests: [2, 2] },
  PRODUCT_DEMO: { hosts: [1, 1], guests: [0, 0] }, AD_NARRATION: { hosts: [1, 1], guests: [0, 0] },
  ROUNDTABLE: { hosts: [1, 2], guests: [1, 2] }, EDUCATIONAL: { hosts: [1, 2], guests: [0, 2] },
} as const;
export type FormatKey = keyof typeof FORMATS;
export const DURATIONS = [15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
export const SCRIPT_LANGS: Record<string, { name: string; reviewNote?: string }> = {
  en: { name: 'English' }, 'en-NG': { name: 'Nigerian English' }, fr: { name: 'French' },
  pcm: { name: 'Nigerian Pidgin', reviewNote: 'Have a fluent speaker review before publishing.' },
  yo: { name: 'Yoruba', reviewNote: 'Have a fluent speaker review before publishing.' },
  ig: { name: 'Igbo', reviewNote: 'Have a fluent speaker review before publishing.' },
  ha: { name: 'Hausa', reviewNote: 'Have a fluent speaker review before publishing.' },
};
const slider = z.number().int().min(0).max(100).default(50);
export const scriptConfigSchema = z.object({
  format: z.enum(Object.keys(FORMATS) as [FormatKey, ...FormatKey[]]),
  hosts: z.array(z.string().trim().min(1).max(60)).min(1).max(2),
  guests: z.array(z.string().trim().min(1).max(60)).max(2).default([]),
  language: z.string().refine(l => l in SCRIPT_LANGS, 'Unsupported script language'),
  durationSec: z.number().int().min(15).max(3600),
  controls: z.object({ humour: slider, seriousness: slider, depth: slider, energy: slider, formality: slider, promotion: slider }).default({}),
  callToAction: z.string().max(300).optional(),
}).superRefine((c, ctx) => {
  const f = FORMATS[c.format];
  if (c.hosts.length < f.hosts[0] || c.hosts.length > f.hosts[1]) ctx.addIssue({ code: 'custom', message: `${c.format} needs ${f.hosts[0]}-${f.hosts[1]} host(s)` });
  if (c.guests.length < f.guests[0] || c.guests.length > f.guests[1]) ctx.addIssue({ code: 'custom', message: `${c.format} needs ${f.guests[0]}-${f.guests[1]} guest(s)` });
  const all = [...c.hosts, ...c.guests].map(n => n.toLowerCase());
  if (new Set(all).size !== all.length) ctx.addIssue({ code: 'custom', message: 'Speaker names must be unique' });
  if (c.durationSec <= 60 && c.durationSec % 5 !== 0) ctx.addIssue({ code: 'custom', message: 'Short videos use 5-second steps (15-60)' });
});
export type ScriptConfig = z.infer<typeof scriptConfigSchema>;
