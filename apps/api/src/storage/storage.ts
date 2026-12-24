import { promises as fs } from 'fs';
import * as path from 'path';
export interface Storage { put(key: string, data: Buffer): Promise<void>; get(key: string): Promise<Buffer>; delete(key: string): Promise<void> }
export const STORAGE = 'STORAGE';

/** Dev/local storage. Production should use an S3-compatible adapter (not built yet) with signed URLs. */
export class LocalStorage implements Storage {
  constructor(private root = path.resolve(process.env.LOCAL_STORAGE_DIR ?? './.storage')) {}
  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return full;
  }
  async put(key: string, data: Buffer) { const f = this.resolve(key); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, data, { flag: 'wx' }); }
  get(key: string) { return fs.readFile(this.resolve(key)); }
  delete(key: string) { return fs.rm(this.resolve(key), { force: true }); }
}
