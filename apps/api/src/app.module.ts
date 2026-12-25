import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthGuard } from './auth/auth.guard';
import { MAILER, makeMailer } from './mail/mailer';
import { OrgController } from './tenancy/org.controller';
import { BrandsController } from './brands/brands.controller';
import { BrandsService } from './brands/brands.service';
import { STORAGE, LocalStorage } from './storage/storage';
import { ScriptsController } from './scripts/scripts.controller';
import { ScriptsService } from './scripts/scripts.service';
import { LLM, LlmService } from './llm/llm';
import { AiService } from './llm/ai.service';
import { AdminController } from './admin/admin.controller';
import { SuperAdminGuard } from './admin/admin.guard';
import { ProvidersService } from './providers/providers.service';
import { EstimateService } from './routing/estimate.service';
import { EstimateController } from './routing/estimate.controller';
import { ProductionController } from './production/production.controller';
import { JobsService } from './production/jobs.service';
import { JobRunner } from './production/runner';
import { AdapterRegistry } from './production/registry';
import { QUEUE, InProcessQueue, BullMqQueue } from './production/queue';
import { PresentersService } from './presenters/presenters.service';
import { RenderController } from './render/render.controller';
import { RenderService } from './render/render.service';
import { CreditsService, CREDIT_STORE, PrismaStore } from './credits/credits.service';
import { SettlementService } from './credits/settlement.service';
import { PaymentsService } from './payments/payments.service';
import { BillingController, WebhookController } from './payments/billing.controller';
import { GATEWAY, PaystackGateway } from './payments/gateway';
import { prisma } from './prisma';
import { SocialController } from './social/social.controller';
import { SocialService, SocialAdapters } from './social/social.service';
import { HealthController } from './health/health.controller';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [AuthController, HealthController, OrgController, BrandsController, ScriptsController, AdminController, EstimateController, ProductionController, RenderController, BillingController, WebhookController, SocialController],
  providers: [SocialAdapters, SocialService, { provide: CREDIT_STORE, useFactory: () => new PrismaStore(prisma) }, CreditsService, SettlementService, PaymentsService, { provide: GATEWAY, useFactory: () => (process.env.PAYSTACK_SECRET_KEY ? new PaystackGateway(process.env.PAYSTACK_SECRET_KEY) : null) }, RenderService, AdapterRegistry, JobRunner, JobsService, PresentersService, { provide: QUEUE, inject: [JobRunner], useFactory: (r: JobRunner) => (process.env.QUEUE_DRIVER === 'bullmq' && process.env.REDIS_URL ? new BullMqQueue(process.env.REDIS_URL) : new InProcessQueue(r)) }, ProvidersService, EstimateService, SuperAdminGuard, LlmService, AiService, { provide: LLM, useExisting: LlmService }, ScriptsService, { provide: STORAGE, useFactory: () => new LocalStorage() }, BrandsService, { provide: MAILER, useFactory: makeMailer }, AuthService, AuthGuard, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
