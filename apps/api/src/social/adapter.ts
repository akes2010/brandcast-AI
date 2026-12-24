export interface Tokens { accessToken: string; refreshToken?: string; expiresAt?: Date; scopes?: string }
export interface VideoUpload { data: Buffer; mime: string; title: string; description: string; tags: string[]; privacy: 'private' | 'unlisted' | 'public' }
export class SocialError extends Error { constructor(public code: 'AUTH' | 'RATE_LIMIT' | 'INVALID' | 'PLATFORM' | 'NETWORK', message: string, public retryable: boolean) { super(message); } }
export interface SocialAdapter {
  readonly platform: string;
  configured(): boolean;
  authUrl(p: { state: string; challenge: string; redirectUri: string }): string;
  exchange(code: string, verifier: string, redirectUri: string): Promise<Tokens & { accountId: string; accountName: string }>;
  refresh(refreshToken: string): Promise<Tokens>;
  publish(t: Tokens, v: VideoUpload): Promise<{ externalId: string; url: string }>;
  revoke(t: Tokens): Promise<void>;
}
