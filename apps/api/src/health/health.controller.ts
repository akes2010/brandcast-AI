import { Controller, Get } from '@nestjs/common';
import { prisma } from '../prisma';
@Controller('v1/health')
export class HealthController {
  @Get() async check() { await prisma.$queryRaw`SELECT 1`; return { status: 'ok', db: 'up', time: new Date().toISOString() }; }
}
