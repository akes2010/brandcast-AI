export type JobState = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
const ALLOWED: Record<JobState, JobState[]> = { QUEUED: ['RUNNING', 'CANCELLED'], RUNNING: ['SUCCEEDED', 'FAILED', 'QUEUED', 'CANCELLED'], SUCCEEDED: [], FAILED: [], CANCELLED: [] };
export const canTransition = (a: JobState, b: JobState) => ALLOWED[a].includes(b);
export const isTerminal = (s: JobState) => ALLOWED[s].length === 0;
export const shouldRetry = (attempts: number, max: number, retryable: boolean) => retryable && attempts < max;
