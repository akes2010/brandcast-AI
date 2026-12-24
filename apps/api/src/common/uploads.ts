import { randomUUID } from 'crypto';
export class UploadError extends Error {}
const MB = 1024 * 1024;
interface Rule { exts: string[]; max: number; check: (b: Buffer) => boolean }
const starts = (b: Buffer, sig: number[]) => sig.every((v, i) => b[i] === v);
const RULES: Record<string, Rule> = {
  'image/png': { exts: ['png'], max: 5 * MB, check: b => starts(b, [0x89, 0x50, 0x4e, 0x47]) },
  'image/jpeg': { exts: ['jpg', 'jpeg'], max: 5 * MB, check: b => starts(b, [0xff, 0xd8, 0xff]) },
  'image/webp': { exts: ['webp'], max: 5 * MB, check: b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  'application/pdf': { exts: ['pdf'], max: 15 * MB, check: b => b.subarray(0, 5).toString() === '%PDF-' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { exts: ['docx'], max: 15 * MB, check: b => starts(b, [0x50, 0x4b, 0x03, 0x04]) },
  'text/csv': { exts: ['csv'], max: 2 * MB, check: b => !b.includes(0) },
  'text/plain': { exts: ['txt'], max: 2 * MB, check: b => !b.includes(0) },
};
export const MAX_UPLOAD_BYTES = 15 * MB;

/** Validates declared MIME, extension, size and magic bytes. Client filename is never used for storage. */
export function validateUpload(buf: Buffer, filename: string, mime: string) {
  const rule = RULES[mime];
  if (!rule) throw new UploadError('File type not allowed');
  const ext = (filename.split('.').pop() ?? '').toLowerCase();
  if (!rule.exts.includes(ext)) throw new UploadError('Extension does not match file type');
  if (buf.length === 0 || buf.length > rule.max) throw new UploadError('File size not allowed');
  if (!rule.check(buf)) throw new UploadError('File content does not match its type');
  return { mime, ext, storageName: `${randomUUID()}.${ext}` };
}
