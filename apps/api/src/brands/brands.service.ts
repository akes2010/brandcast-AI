import { Injectable, Inject, NotFoundException, BadRequestException } from '@nestjs/common';
import { prisma } from '../prisma';
import * as S from './schemas';
import { assessReadiness } from './readiness';
import { safeFetchText, UnsafeUrlError } from '../common/ssrf';
import { validateUpload, UploadError } from '../common/uploads';
import { Storage, STORAGE } from '../storage/storage';

/** Every query is scoped by orgId, and child records are only reachable through an org-owned parent. */
@Injectable()
export class BrandsService {
  constructor(@Inject(STORAGE) private storage: Storage) {}

  private async brand(orgId: string, id: string) {
    const b = await prisma.brandProfile.findFirst({ where: { id, orgId, deletedAt: null } });
    if (!b) throw new NotFoundException('Brand not found');
    return b;
  }
  list(orgId: string) { return prisma.brandProfile.findMany({ where: { orgId, deletedAt: null }, orderBy: { createdAt: 'desc' } }); }
  create(orgId: string, input: unknown) { return prisma.brandProfile.create({ data: { ...S.brandSchema.parse(input), orgId } }); }
  get(orgId: string, id: string) { return this.brand(orgId, id); }
  async update(orgId: string, id: string, input: unknown) {
    await this.brand(orgId, id);
    return prisma.brandProfile.update({ where: { id }, data: S.brandSchema.partial().parse(input) });
  }
  async remove(orgId: string, id: string) { await this.brand(orgId, id); await prisma.brandProfile.update({ where: { id }, data: { deletedAt: new Date() } }); }

  async addProduct(orgId: string, brandId: string, input: unknown) {
    await this.brand(orgId, brandId);
    return prisma.product.create({ data: { ...S.productSchema.parse(input), orgId, brandId } });
  }
  async products(orgId: string, brandId: string) { await this.brand(orgId, brandId); return prisma.product.findMany({ where: { orgId, brandId, deletedAt: null } }); }

  async documents(orgId: string, brandId: string) { await this.brand(orgId, brandId); return prisma.knowledgeDocument.findMany({ where: { orgId, brandId }, orderBy: { createdAt: 'desc' }, select: { id: true, source: true, title: true, sourceUrl: true, createdAt: true } }); }

  async addPaste(orgId: string, brandId: string, input: unknown) {
    await this.brand(orgId, brandId); const d = S.pasteSchema.parse(input);
    return prisma.knowledgeDocument.create({ data: { orgId, brandId, source: 'PASTE', title: d.title, text: d.text } });
  }
  async addUrl(orgId: string, brandId: string, input: unknown) {
    await this.brand(orgId, brandId); const { url } = S.urlSchema.parse(input);
    try {
      const { finalUrl, text } = await safeFetchText(url);
      return prisma.knowledgeDocument.create({ data: { orgId, brandId, source: 'URL', title: finalUrl, sourceUrl: finalUrl, text: text.slice(0, 200_000) } });
    } catch (e) {
      if (e instanceof UnsafeUrlError) throw new BadRequestException(`${e.message}. You can paste the content instead.`);
      throw new BadRequestException('Could not retrieve that page. You can paste the content instead.');
    }
  }
  async upload(orgId: string, userId: string, brandId: string, file?: { buffer: Buffer; originalname: string; mimetype: string }) {
    await this.brand(orgId, brandId);
    if (!file) throw new BadRequestException('No file');
    let v; try { v = validateUpload(file.buffer, file.originalname, file.mimetype); } catch (e) { if (e instanceof UploadError) throw new BadRequestException(e.message); throw e; }
    const storageKey = `${orgId}/${v.storageName}`;
    await this.storage.put(storageKey, file.buffer);
    return prisma.mediaAsset.create({ data: { orgId, brandId, storageKey, mime: v.mime, sizeBytes: file.buffer.length, originalName: file.originalname.slice(0, 200), createdBy: userId } });
  }

  async facts(orgId: string, brandId: string) { await this.brand(orgId, brandId); return prisma.knowledgeFact.findMany({ where: { orgId, brandId }, orderBy: { createdAt: 'asc' } }); }
  async addFact(orgId: string, brandId: string, input: unknown) {
    await this.brand(orgId, brandId);
    return prisma.knowledgeFact.create({ data: { ...S.factSchema.parse(input), orgId, brandId, status: 'APPROVED', evidence: 'USER_PROVIDED' } });
  }
  async updateFact(orgId: string, id: string, input: unknown) {
    const f = await prisma.knowledgeFact.findFirst({ where: { id, orgId } });
    if (!f) throw new NotFoundException('Fact not found');
    return prisma.knowledgeFact.update({ where: { id }, data: S.factUpdateSchema.parse(input) });
  }
  async readiness(orgId: string, brandId: string) { return assessReadiness((await this.facts(orgId, brandId)) as any); }

  async createProject(orgId: string, input: unknown) {
    const d = S.projectSchema.parse(input);
    await this.brand(orgId, d.brandId);
    if (d.productId && !(await prisma.product.findFirst({ where: { id: d.productId, orgId, brandId: d.brandId, deletedAt: null } }))) throw new NotFoundException('Product not found');
    return prisma.project.create({ data: { ...d, orgId } });
  }
  projects(orgId: string) { return prisma.project.findMany({ where: { orgId, status: { not: 'ARCHIVED' } }, orderBy: { createdAt: 'desc' } }); }
}
