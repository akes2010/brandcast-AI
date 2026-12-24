import { Injectable } from '@nestjs/common';
import type { ProviderAdapter } from '../providers/adapter';
import { GenericHttpAdapter } from '../providers/http.adapter';
import { MockAdapter } from './mock.adapter';
@Injectable() export class AdapterRegistry {
  private m = new Map<string, ProviderAdapter>();
  constructor() {
    this.m.set('generic-http', new GenericHttpAdapter());
    if (process.env.ALLOW_MOCK_PROVIDER === 'true') this.m.set('mock', new MockAdapter());
  }
  register(key: string, a: ProviderAdapter) { this.m.set(key, a); }
  get(key: string) { return this.m.get(key); }
}
