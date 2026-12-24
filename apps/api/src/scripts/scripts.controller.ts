import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { ctxOrg } from '../common/ctx';
import { ScriptsService } from './scripts.service';

const AI_LIMIT = { default: { limit: 10, ttl: 60_000 } };
@Controller('v1') @UseGuards(AuthGuard)
export class ScriptsController {
  constructor(private s: ScriptsService) {}
  @Throttle(AI_LIMIT) @Post('projects/:id/scripts') generate(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.generate(ctxOrg(r, 'EDITOR'), r.user.id, id, b); }
  @Get('projects/:id/scripts') list(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.list(ctxOrg(r), id); }
  @Get('scripts/:id') get(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.get(ctxOrg(r), id); }
  @Patch('scripts/:id/lines/:index') edit(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Param('index', ParseIntPipe) i: number, @Body() b: unknown) { return this.s.editLine(ctxOrg(r, 'EDITOR'), r.user.id, id, i, b); }
  @Throttle(AI_LIMIT) @Post('scripts/:id/lines/:index/regenerate') regen(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Param('index', ParseIntPipe) i: number, @Body() b: any) { return this.s.regenerateLine(ctxOrg(r, 'EDITOR'), r.user.id, id, i, b?.instruction); }
  @Post('scripts/:id/approve') approve(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: any) { return this.s.approve(ctxOrg(r, 'APPROVER'), r.user.id, id, String(b?.versionId)); }
  @Throttle(AI_LIMIT) @Post('brands/:id/documents/:docId/extract-facts') extract(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Param('docId', ParseUUIDPipe) d: string) { return this.s.extractFacts(ctxOrg(r, 'EDITOR'), id, d); }
}
