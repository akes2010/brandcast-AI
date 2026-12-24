import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { ctxOrg } from '../common/ctx';
import { MAX_UPLOAD_BYTES } from '../common/uploads';
import { BrandsService } from './brands.service';

@Controller('v1') @UseGuards(AuthGuard)
export class BrandsController {
  constructor(private s: BrandsService) {}
  @Get('brands') list(@Req() r: any) { return this.s.list(ctxOrg(r)); }
  @Post('brands') create(@Req() r: any, @Body() b: unknown) { return this.s.create(ctxOrg(r, 'EDITOR'), b); }
  @Get('brands/:id') get(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.get(ctxOrg(r), id); }
  @Patch('brands/:id') update(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.update(ctxOrg(r, 'EDITOR'), id, b); }
  @Delete('brands/:id') @HttpCode(204) remove(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.remove(ctxOrg(r, 'ADMIN'), id); }

  @Get('brands/:id/products') products(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.products(ctxOrg(r), id); }
  @Post('brands/:id/products') addProduct(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.addProduct(ctxOrg(r, 'EDITOR'), id, b); }

  @Get('brands/:id/documents') documents(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.documents(ctxOrg(r), id); }
  @Post('brands/:id/documents/paste') paste(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.addPaste(ctxOrg(r, 'EDITOR'), id, b); }
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('brands/:id/documents/url')
  url(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.addUrl(ctxOrg(r, 'EDITOR'), id, b); }
  @Throttle({ default: { limit: 20, ttl: 60_000 } }) @Post('brands/:id/assets')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  upload(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() f: any) { return this.s.upload(ctxOrg(r, 'EDITOR'), r.user.id, id, f); }

  @Get('brands/:id/facts') facts(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.facts(ctxOrg(r), id); }
  @Post('brands/:id/facts') addFact(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.addFact(ctxOrg(r, 'EDITOR'), id, b); }
  @Patch('facts/:id') updateFact(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.updateFact(ctxOrg(r, 'EDITOR'), id, b); }
  @Get('brands/:id/readiness') readiness(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.readiness(ctxOrg(r), id); }

  @Get('projects') projects(@Req() r: any) { return this.s.projects(ctxOrg(r)); }
  @Post('projects') createProject(@Req() r: any, @Body() b: unknown) { return this.s.createProject(ctxOrg(r, 'EDITOR'), b); }
}
