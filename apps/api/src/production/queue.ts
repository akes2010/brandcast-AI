import { Queue, Worker } from 'bullmq';
export interface Runner { run(jobId: string): Promise<'done' | 'retry'> }
export interface JobQueue { enqueue(jobId: string): Promise<void> }
export const QUEUE = 'JOB_QUEUE';

/** DEV ONLY: runs in the API process, loses work on restart. */
export class InProcessQueue implements JobQueue {
  constructor(private runner: Runner) {}
  async enqueue(id: string) { setImmediate(async () => { for (let i = 0; i < 5; i++) { const r = await this.runner.run(id).catch(() => 'retry' as const); if (r === 'done') return; } }); }
}
/** Durable queue on Redis. Written but NOT yet run against a live Redis. */
export class BullMqQueue implements JobQueue {
  private q: Queue;
  constructor(url: string) { this.q = new Queue('generation', { connection: { url }, defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 1000, removeOnFail: 5000 } }); }
  async enqueue(id: string) { await this.q.add('run', { jobId: id }, { jobId: id }); }
}
export function startWorker(url: string, runner: Runner) {
  return new Worker('generation', async j => { if ((await runner.run(j.data.jobId)) === 'retry') throw new Error('retry'); }, { connection: { url }, concurrency: 2 });
}
