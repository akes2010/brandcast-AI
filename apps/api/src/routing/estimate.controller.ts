import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { ctxOrg } from '../common/ctx';
import { EstimateService } from './estimate.service';
@Controller('v1') @UseGuards(AuthGuard)
export class EstimateController {
  constructor(private e: EstimateService) {}
  @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Post('estimates') @HttpCode(200)
  estimate(@Req() r: any, @Body() b: unknown) { ctxOrg(r, 'VIEWER'); return this.e.run(b, 'customer'); }
}
