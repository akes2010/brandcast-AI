import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { prisma } from '../prisma';
import { SCRIPT_LANGS } from '../scripts/formats';

const base = z.object({ name: z.string().trim().min(1).max(60), avatarAssetId: z.string().uuid().optional(), voiceProvider: z.string().max(60).optional(), voiceId: z.string().max(120).optional(),
  language: z.string().refine(l => l in SCRIPT_LANGS, 'Unsupported language'), accent: z.string().max(60).optional(), speed: z.number().min(0.5).max(2).default(1), tone: z.string().max(200).optional(),
  appearance: z.string().max(300).optional(), background: z.string().max(200).optional(), pronunciations: z.record(z.string().max(60), z.string().max(120)).default({}),
  consentConfirmed: z.boolean().default(false), consentNote: z.string().max(500).optional() });
/** A likeness or voice reference may only be saved when the user confirms they are authorised to use it. */
const needsConsent = (d: any) => !!(d.avatarAssetId || d.voiceId);

@Injectable()
export class PresentersService {
  list(orgId: string) { return prisma.presenterProfile.findMany({ where: { orgId, deletedAt: null }, orderBy: { createdAt: 'desc' } }); }
  async create(orgId: string, input: unknown) {
    const d = base.parse(input); if (needsConsent(d) && !d.consentConfirmed) throw new BadRequestException('Confirm you are authorised to use this likeness or voice');
    if (d.avatarAssetId && !(await prisma.mediaAsset.findFirst({ where: { id: d.avatarAssetId, orgId } }))) throw new NotFoundException('Avatar image not found');
    return prisma.presenterProfile.create({ data: { ...d, orgId } });
  }
  async update(orgId: string, id: string, input: unknown) {
    const cur = await prisma.presenterProfile.findFirst({ where: { id, orgId, deletedAt: null } }); if (!cur) throw new NotFoundException('Presenter not found');
    const d = base.partial().parse(input); const merged = { ...cur, ...d };
    if (needsConsent(merged) && !merged.consentConfirmed) throw new BadRequestException('Confirm you are authorised to use this likeness or voice');
    if (d.avatarAssetId && !(await prisma.mediaAsset.findFirst({ where: { id: d.avatarAssetId, orgId } }))) throw new NotFoundException('Avatar image not found');
    return prisma.presenterProfile.update({ where: { id }, data: d });
  }
  async remove(orgId: string, id: string) {
    const r = await prisma.presenterProfile.updateMany({ where: { id, orgId, deletedAt: null }, data: { deletedAt: new Date() } }); if (!r.count) throw new NotFoundException('Presenter not found');
  }
}
