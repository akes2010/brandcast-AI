import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
/** Use after AuthGuard. Only users flagged isSuperAdmin pass. */
@Injectable() export class SuperAdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) { if (!ctx.switchToHttp().getRequest().user?.isSuperAdmin) throw new ForbiddenException(); return true; }
}
