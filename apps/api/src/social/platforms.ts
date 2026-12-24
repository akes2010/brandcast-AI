/** `direct: true` means an official-API adapter exists in THIS codebase. It does not mean the platform has approved your app; check each platform's current requirements. */
export const PLATFORMS = {
  YOUTUBE: { label: 'YouTube', direct: true, titleMax: 100, descMax: 5000, env: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] },
  FACEBOOK: { label: 'Facebook', direct: false, titleMax: 100, descMax: 2000, env: [] as string[] },
  INSTAGRAM: { label: 'Instagram', direct: false, titleMax: 100, descMax: 2000, env: [] as string[] },
  TIKTOK: { label: 'TikTok', direct: false, titleMax: 100, descMax: 2000, env: [] as string[] },
  LINKEDIN: { label: 'LinkedIn', direct: false, titleMax: 100, descMax: 2000, env: [] as string[] },
} as const;
export type PlatformKey = keyof typeof PLATFORMS;
/** Strips #, spaces and symbols, removes duplicates, caps count and length. */
export function cleanHashtags(list: string[], max = 15): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const raw of list) { const t = raw.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 30); if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); } if (out.length >= max) break; }
  return out;
}
