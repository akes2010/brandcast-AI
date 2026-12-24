import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { prisma } from '../prisma';

@Controller('v1/organisations') @UseGuards(AuthGuard)
export class OrgController {
  /** Lists only organisations the caller belongs to. */
  @Get() async mine(@Req() req: any) {
    const rows = await prisma.membership.findMany({ where: { userId: req.user.id }, include: { org: true } });
    return rows.map(m => ({ id: m.org.id, name: m.org.name, type: m.org.type, role: m.role }));
  }
}
