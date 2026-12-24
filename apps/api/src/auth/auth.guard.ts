import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { resolveRole } from '../tenancy/policy';

/** Requires a valid session cookie; if x-org-id is sent, requires membership in that org. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthService) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const user = await this.auth.userFromSession(req.cookies?.bc_session);
    if (!user) throw new UnauthorizedException();
    req.user = user;
    const orgId = req.headers['x-org-id'];
    if (orgId) {
      try { req.orgRole = resolveRole(user.memberships, String(orgId), 'VIEWER', user.isSuperAdmin); req.orgId = String(orgId); }
      catch { throw new ForbiddenException(); }
    }
    return true;
  }
}
