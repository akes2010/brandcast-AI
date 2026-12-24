import { Body, Controller, Get, Headers, HttpCode, Post, Query, Req, UnauthorizedException, UseGuards, BadRequestException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { ctxOrg } from '../common/ctx';
import { CreditsService } from '../credits/credits.service';
import { PaymentsService } from './payments.service';
import { prisma } from '../prisma';

@Controller('v1/billing') @UseGuards(AuthGuard)
export class BillingController {
  constructor(private c: CreditsService, private p: PaymentsService) {}
  @Get('wallet') wallet(@Req() r: any) { return this.c.wallet(ctxOrg(r)); }
  @Get('ledger') ledger(@Req() r: any, @Query('limit') limit?: string, @Query('before') before?: string) { return this.c.ledger(ctxOrg(r, 'ADMIN'), Number(limit) || 50, before); }
  @Get('packs') packs() { return this.p.packs(); }
  @Get('payments') payments(@Req() r: any) { return prisma.paymentTransaction.findMany({ where: { orgId: ctxOrg(r, 'ADMIN') }, orderBy: { createdAt: 'desc' }, take: 50, select: { reference: true, amountMinor: true, currency: true, credits: true, status: true, createdAt: true } }); }
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('checkout')
  checkout(@Req() r: any, @Body() b: any) { if (typeof b?.packId !== 'string') throw new BadRequestException('packId required'); return this.p.checkout(ctxOrg(r, 'ADMIN'), r.user.id, r.user.email, b.packId); }
  @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Get('verify') @HttpCode(200)
  verify(@Req() r: any, @Query('reference') ref: string) { return this.p.fulfil(String(ref ?? ''), ctxOrg(r, 'VIEWER')); }
}
@Controller('v1/webhooks')
export class WebhookController {
  constructor(private p: PaymentsService) {}
  @Throttle({ default: { limit: 120, ttl: 60_000 } }) @Post('paystack') @HttpCode(200)
  async paystack(@Req() req: any, @Headers('x-paystack-signature') sig?: string) {
    if (!req.rawBody || !(await this.p.webhook(req.rawBody, sig))) throw new UnauthorizedException(); return { received: true };
  }
}
