import { Injectable, Optional } from '@nestjs/common';
import { prisma } from '../prisma';
import { CreditsService } from './credits.service';

/** Settles a reservation once every job in it has finished. Failed and cancelled jobs are not charged (policy: provider failure and user cancellation refund). */
@Injectable()
export class SettlementService {
  constructor(private credits: CreditsService) {}
  async check(reservationId: string | null | undefined) {
    if (!reservationId) return;
    const jobs = await prisma.generationJob.findMany({ where: { reservationId }, select: { state: true, estimatedCredits: true } });
    if (!jobs.length || jobs.some((j: any) => j.state === 'QUEUED' || j.state === 'RUNNING')) return;
    const charge = jobs.filter((j: any) => j.state === 'SUCCEEDED').reduce((n: number, j: any) => n + j.estimatedCredits, 0);
    if (charge === 0) await this.credits.release(reservationId); else await this.credits.settle(reservationId, charge);
  }
}
