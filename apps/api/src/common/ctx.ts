import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { hasRole, Role } from '../tenancy/policy';
/** Returns the caller's verified org id (set by AuthGuard) after checking the minimum role. */
export function ctxOrg(req: any, min: Role = 'VIEWER'): string {
  if (!req.orgId) throw new BadRequestException('x-org-id header required');
  if (!hasRole(req.orgRole, min)) throw new ForbiddenException();
  return req.orgId;
}
