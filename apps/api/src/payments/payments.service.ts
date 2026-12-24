import { Injectable, Inject, NotFoundException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { prisma } from '../prisma';
import { CreditsService } from '../credits/credits.service';
import { PaymentGateway, GATEWAY } from './gateway';

@Injectable()
export class PaymentsService {
  constructor(@Inject(GATEWAY) private gw: PaymentGateway | null, private credits: CreditsService) {}
  private need() { if (!this.gw) throw new ServiceUnavailableException('Payments are not configured yet'); return this.gw; }
  packs() { return prisma.creditPack.findMany({ where: { active: true }, orderBy: { priceMinor: 'asc' } }); }

  async checkout(orgId: string, userId: string, email: string, packId: string) {
    const gw = this.need(); const pack = await prisma.creditPack.findFirst({ where: { id: packId, active: true } }); if (!pack) throw new NotFoundException('Credit pack not found');
    const reference = `bc_${randomUUID().replace(/-/g, '')}`;   // amount, credits and currency come from the pack row, never from the client
    await prisma.paymentTransaction.create({ data: { orgId, userId, gateway: gw.name, reference, packId, amountMinor: pack.priceMinor, currency: pack.currency, credits: pack.credits } });
    const { authorizationUrl } = await gw.initialize({ reference, email, amountMinor: pack.priceMinor, currency: pack.currency, callbackUrl: `${process.env.APP_URL ?? 'http://localhost:3000'}/dashboard/billing`, metadata: { orgId, packId } });
    return { reference, authorizationUrl };
  }
  /** The only place credits are granted for a payment. Always re-verifies with the gateway; a browser redirect or webhook alone proves nothing. */
  async fulfil(reference: string, orgId?: string) {
    const gw = this.need(); const p = await prisma.paymentTransaction.findUnique({ where: { reference } });
    if (!p || (orgId && p.orgId !== orgId)) throw new NotFoundException('Payment not found');
    if (p.status === 'SUCCESS') return { status: 'SUCCESS', credits: p.credits };
    const v = await gw.verify(reference);
    if (v.status === 'pending') return { status: 'PENDING' };
    if (v.status === 'failed') { await prisma.paymentTransaction.updateMany({ where: { id: p.id, status: 'PENDING' }, data: { status: 'FAILED', note: 'Gateway reported failure' } }); return { status: 'FAILED' }; }
    if (v.amountMinor !== p.amountMinor || v.currency !== p.currency) {
      await prisma.paymentTransaction.updateMany({ where: { id: p.id, status: 'PENDING' }, data: { status: 'FAILED', note: 'Amount or currency mismatch' } });
      await prisma.auditLog.create({ data: { orgId: p.orgId, action: 'payment.mismatch', target: reference } }); return { status: 'FAILED' };
    }
    await this.credits.grant(p.orgId, p.credits, 'PURCHASE', `payment:${reference}`, p.id, `Pack purchase ${reference}`);   // idempotent: safe if we crash before the status update
    await prisma.paymentTransaction.updateMany({ where: { id: p.id, status: 'PENDING' }, data: { status: 'SUCCESS', verifiedAt: new Date() } });
    return { status: 'SUCCESS', credits: p.credits };
  }
  async webhook(raw: Buffer, signature: string | undefined) {
    const gw = this.need(); const ev = gw.parseWebhook(raw, signature); if (!ev) return false;
    if (ev.event === 'charge.success' && ev.reference) await this.fulfil(ev.reference).catch(() => {});
    return true;
  }
}
