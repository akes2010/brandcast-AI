import { spawn } from 'child_process';
import { PRESETS, PresetKey, Quality, QUALITIES, sizeFor, captionMarginV } from './presets';

export class RenderError extends Error {}
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Runs a binary with an argument array (never a shell), a hard timeout and capped stderr. */
export function run(bin: 'ffmpeg' | 'ffprobe', args: string[], opts: { cwd: string; timeoutMs: number }): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { cwd: opts.cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: false, env: { PATH: process.env.PATH ?? '/usr/bin:/bin' } });
    let out = '', err = ''; const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new RenderError('Render timed out')); }, opts.timeoutMs);
    p.stdout.on('data', d => { if (out.length < 1_000_000) out += d; }); p.stderr.on('data', d => { if (err.length < 20_000) err += d; });
    p.on('error', e => { clearTimeout(timer); reject(new RenderError(`Cannot start ${bin}: ${e.message}`)); });
    p.on('close', code => { clearTimeout(timer); code === 0 ? resolve(out) : reject(new RenderError(`${bin} failed (${code}): ${err.split('\n').slice(-4).join(' ').slice(0, 300)}`)); });
  });
}
export interface RenderOpts { preset: PresetKey; quality: Quality; durationSec: number; brandColor?: string; inputVideo?: string; inputHasAudio?: boolean; logoFile?: string; subtitleFile: string; output: string }

/** All filter text is built from constants and validated numbers/hex only. User text lives in the caption FILE, never in arguments. */
export function buildRenderArgs(o: RenderOpts): string[] {
  if (!PRESETS[o.preset] || !QUALITIES[o.quality]) throw new RenderError('Bad preset');
  if (!(o.durationSec > 0 && o.durationSec <= 3600)) throw new RenderError('Bad duration');
  const color = o.brandColor ?? '#1e1b4b'; if (!HEX.test(color)) throw new RenderError('Bad colour');
  const { w, h } = sizeFor(o.preset, o.quality); const crf = QUALITIES[o.quality].crf; const dur = o.durationSec.toFixed(2);
  const args = ['-nostdin', '-y', '-hide_banner', '-loglevel', 'error'];
  const idx = { logo: -1, audio: -1 }; let n = 0; const filters: string[] = [];
  if (o.inputVideo) {   // fit without cropping the subject: blurred fill behind a contained copy
    args.push('-i', o.inputVideo); n++;
    filters.push(`[0:v]split[a][b];[a]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=20:2[bg];[b]scale=${w}:${h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[v0]`);
  } else { args.push('-f', 'lavfi', '-i', `color=c=0x${color.slice(1)}:s=${w}x${h}:r=25:d=${dur}`); n++; filters.push('[0:v]setsar=1[v0]'); }
  if (o.logoFile) { args.push('-i', o.logoFile); idx.logo = n++; filters.push(`[${idx.logo}:v]scale=${Math.round(w * 0.18)}:-1[lg];[v0][lg]overlay=${Math.round(w * 0.04)}:${Math.round(h * 0.04)}[v1]`); } else filters.push('[v0]null[v1]');
  const size = Math.max(10, Math.round(PRESETS[o.preset].h >= PRESETS[o.preset].w ? 13 : 15));
  filters.push(`[v1]subtitles=${o.subtitleFile}:force_style='FontSize=${size},Alignment=2,MarginV=${captionMarginV(o.preset)},Outline=2,Shadow=0,PrimaryColour=&H00FFFFFF&,OutlineColour=&H00000000&'[vout]`);
  const hasAudio = !!(o.inputVideo && o.inputHasAudio);
  if (!hasAudio) { args.push('-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo`); idx.audio = n++; }
  args.push('-filter_complex', filters.join(';'), '-map', '[vout]', '-map', hasAudio ? '0:a:0' : `${idx.audio}:a:0`);
  if (hasAudio) args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11');   // consistent loudness
  args.push('-t', dur, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-r', '25', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', o.output);
  return args;
}
export async function probe(file: string, cwd: string) {
  const j = JSON.parse(await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file], { cwd, timeoutMs: 20000 }));
  const v = (j.streams ?? []).find((s: any) => s.codec_type === 'video'); const a = (j.streams ?? []).find((s: any) => s.codec_type === 'audio');
  return { width: v?.width as number | undefined, height: v?.height as number | undefined, vcodec: v?.codec_name as string | undefined, hasAudio: !!a, duration: parseFloat(j.format?.duration ?? '0') };
}
export const thumbArgs = (input: string, output: string, atSec: number) => ['-nostdin', '-y', '-hide_banner', '-loglevel', 'error', '-ss', atSec.toFixed(2), '-i', input, '-frames:v', '1', '-q:v', '4', output];
