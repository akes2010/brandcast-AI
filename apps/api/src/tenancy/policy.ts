export type Role = 'SUPER_ADMIN' | 'OWNER' | 'ADMIN' | 'EDITOR' | 'APPROVER' | 'VIEWER';
const RANK: Record<Role, number> = { VIEWER: 1, APPROVER: 2, EDITOR: 3, ADMIN: 4, OWNER: 5, SUPER_ADMIN: 6 };
export interface Mem { orgId: string; role: Role }

/** Pure tenant check: returns caller's role in orgId or throws. No membership => no access. */
export function resolveRole(memberships: Mem[], orgId: string, min: Role = 'VIEWER', isSuperAdmin = false): Role {
  if (isSuperAdmin) return 'SUPER_ADMIN';
  const m = memberships.find(x => x.orgId === orgId);
  if (!m) throw new Error('FORBIDDEN_TENANT');
  if (RANK[m.role] < RANK[min]) throw new Error('FORBIDDEN_ROLE');
  return m.role;
}

export const hasRole = (role: Role | undefined, min: Role) => !!role && RANK[role] >= RANK[min];
