export async function api<T = any>(path: string, init: RequestInit & { orgId?: string } = {}): Promise<T> {
  const { orgId, ...rest } = init;
  const isForm = typeof FormData !== 'undefined' && rest.body instanceof FormData;
  const res = await fetch(`/api${path}`, { credentials: 'include', ...rest,
    headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(orgId ? { 'x-org-id': orgId } : {}), ...(rest.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}
