import { randomUUID } from 'crypto';
import type { ProviderAdapter, JobRequest, JobStatus } from '../providers/adapter';
/** DEMO ONLY. Produces a text placeholder instead of media. Enabled only when ALLOW_MOCK_PROVIDER=true. Proves the pipeline, not any vendor. */
export class MockAdapter implements ProviderAdapter {
  private jobs = new Map<string, JobRequest>();
  async health() { return { ok: true, detail: 'mock' }; }
  async submit(req: JobRequest) { const id = `mock-${randomUUID()}`; this.jobs.set(id, req); return { externalId: id }; }
  async status(id: string): Promise<JobStatus> { return this.jobs.has(id) ? { state: 'SUCCEEDED', progress: 100 } : { state: 'FAILED', error: { code: 'INVALID_INPUT', message: 'Unknown mock job', retryable: false } }; }
  async cancel(id: string) { this.jobs.delete(id); }
  async handleWebhook() { return null; }
  async fetchOutput(id: string) { const r = this.jobs.get(id); return { data: Buffer.from(`DEMO OUTPUT (mock provider, not real media)\ncapability=${r?.capability}\nmode=${r?.mode}\n${r?.text ?? ''}`), mime: 'text/plain', ext: 'txt' }; }
  async usage() { return null; }
}
