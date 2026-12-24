import type { Capability } from '@prisma/client';
export interface JobRequest { capability: Capability; mode: string; model: string; durationSec?: number; aspectRatio?: string; language?: string; prompt?: string; referenceAssetUrls?: string[]; text?: string }
export type JobState = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
export interface JobStatus { state: JobState; progress?: number; outputUrl?: string; error?: NormalisedError }
export interface NormalisedError { code: 'AUTH' | 'RATE_LIMIT' | 'INVALID_INPUT' | 'PROVIDER_DOWN' | 'CONTENT_POLICY' | 'UNKNOWN'; message: string; retryable: boolean }
export interface UsageReport { units: number; unit: string }
/** Connection details for one configured provider; the credential is decrypted only in memory for the call. */
export interface ProviderConnection { baseUrl: string; authMethod: 'BEARER' | 'API_KEY_HEADER' | 'BASIC' | 'NONE'; authHeaderName?: string | null; credential?: string | null }

/** Contract every provider adapter implements. Vendor capabilities and prices come from admin configuration, never from code. */
export interface ProviderAdapter {
  health(ctx?: ProviderConnection): Promise<{ ok: boolean; detail?: string }>;
  submit(req: JobRequest, ctx: ProviderConnection): Promise<{ externalId: string }>;
  status(externalId: string, ctx: ProviderConnection): Promise<JobStatus>;
  cancel(externalId: string, ctx: ProviderConnection): Promise<void>;
  handleWebhook(rawBody: Buffer, signature: string | undefined): Promise<{ externalId: string; status: JobStatus } | null>; // must verify signature
  fetchOutput(externalId: string, ctx: ProviderConnection): Promise<{ data: Buffer; mime: string; ext: string }>;
  usage(externalId: string, ctx: ProviderConnection): Promise<UsageReport | null>;
}
