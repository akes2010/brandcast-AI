import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import { SuperAdminGuard } from './admin.guard';
import { ProvidersService } from '../providers/providers.service';
import { EstimateService } from '../routing/estimate.service';
import { prisma } from '../prisma';
import { CreditsService, InsufficientCredits } from '../credits/credits.service';
import { AiService } from '../llm/ai.service';

const tierSchema = z.object({ minQuality: z.number().int().min(1).max(10), resolution: z.string().max(20).default('720p'), maxCostPerJobMicroUsd: z.number().int().min(0).nullable().optional(), description: z.string().max(300).optional() });
const packSchema = z.object({ name: z.string().trim().min(1).max(80), credits: z.number().int().min(1).max(10_000_000), priceMinor: z.number().int().min(1).max(10_000_000_000), currency: z.string().length(3).toUpperCase().default('NGN'), active: z.boolean().default(true) });
const adjustSchema = z.object({ orgId: z.string().uuid(), delta: z.number().int().refine(n => n !== 0), reason: z.string().trim().min(5).max(300) });
const pricingSchema = z.object({ creditValueMicroUsd: z.number().int().min(1), targetMarginBps: z.number().int().min(0).max(9500), overheadMicroUsd: z.number().int().min(0), minPriceMicroUsd: z.number().int().min(0) });

@Controller('v1/admin') @UseGuards(AuthGuard, SuperAdminGuard)
export class AdminController {
  constructor(private p: ProvidersService, private e: EstimateService, private c: CreditsService, private ai: AiService) {}
  @Get('ai') aiInfo() { return this.ai.info(); }
  @Put('ai') aiSave(@Req() r: any, @Body() b: unknown) { return this.ai.save(r.user.id, b); }
  @Delete('ai/key') @HttpCode(204) aiClear(@Req() r: any) { return this.ai.clearKey(r.user.id); }
  @Post('ai/test') @HttpCode(200) aiTest(@Req() r: any) { return this.ai.test(r.user.id); }
  @Get('providers') list() { return this.p.list(); }
  @Post('providers') create(@Req() r: any, @Body() b: unknown) { return this.p.create(r.user.id, b); }
  @Patch('providers/:id') update(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.p.update(r.user.id, id, b); }
  @Delete('providers/:id/credential') @HttpCode(204) clear(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.p.clearCredential(r.user.id, id); }
  @Delete('providers/:id') @HttpCode(204) remove(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.p.remove(r.user.id, id); }
  @Post('providers/:id/health-check') @HttpCode(200) health(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.p.healthCheck(r.user.id, id); }
  @Post('providers/:id/models') addModel(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.p.addModel(r.user.id, id, b); }
  @Patch('models/:id') updModel(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.p.updateModel(r.user.id, id, b); }
  @Post('models/:id/verify-pricing') @HttpCode(200) verify(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.p.verifyPricing(r.user.id, id); }
  @Delete('models/:id') @HttpCode(204) delModel(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.p.removeModel(r.user.id, id); }

  @Get('tiers') tiers() { return prisma.productionTier.findMany(); }
  @Put('tiers/:key') async putTier(@Req() r: any, @Param('key') key: string, @Body() b: unknown) {
    if (!['ECONOMY', 'STANDARD', 'PREMIUM'].includes(key)) throw new BadRequestException('Unknown tier'); const d = tierSchema.parse(b);
    const t = await prisma.productionTier.upsert({ where: { key: key as any }, update: d, create: { key: key as any, ...d } }); await prisma.auditLog.create({ data: { actorId: r.user.id, action: 'tier.update', target: key, meta: d as any } }); return t;
  }
  @Get('pricing') pricing() { return prisma.pricingConfig.findUnique({ where: { id: 1 } }); }
  @Put('pricing') async putPricing(@Req() r: any, @Body() b: unknown) {
    const d = pricingSchema.parse(b);
    const c = await prisma.pricingConfig.upsert({ where: { id: 1 }, update: { ...d, configured: true }, create: { id: 1, ...d, configured: true } }); await prisma.auditLog.create({ data: { actorId: r.user.id, action: 'pricing.update', meta: d as any } }); return c;
  }
  @Post('estimate') @HttpCode(200) adminEstimate(@Body() b: unknown) { return this.e.run(b, 'admin'); }

  @Get('packs') packs() { return prisma.creditPack.findMany({ orderBy: { priceMinor: 'asc' } }); }
  @Post('packs') async addPack(@Req() r: any, @Body() b: unknown) { const d = packSchema.parse(b); const p = await prisma.creditPack.create({ data: d }); await prisma.auditLog.create({ data: { actorId: r.user.id, action: 'pack.create', target: p.id, meta: d as any } }); return p; }
  @Patch('packs/:id') async updPack(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { const d = packSchema.partial().parse(b); const p = await prisma.creditPack.update({ where: { id }, data: d }); await prisma.auditLog.create({ data: { actorId: r.user.id, action: 'pack.update', target: id, meta: d as any } }); return p; }
  /** Manual credit correction with a mandatory reason; recorded in the ledger and the audit log. */
  @Post('credits/adjust') @HttpCode(200) async adjust(@Req() r: any, @Body() b: unknown) {
    const d = adjustSchema.parse(b);
    try { await this.c.adjust(d.orgId, d.delta, d.reason, r.user.id); } catch (e) { if (e instanceof InsufficientCredits) throw new BadRequestException('Adjustment would make the balance negative'); throw e; }
    await prisma.auditLog.create({ data: { actorId: r.user.id, orgId: d.orgId, action: 'credits.adjust', meta: { delta: d.delta, reason: d.reason } } }); return this.c.wallet(d.orgId);
  }
}
