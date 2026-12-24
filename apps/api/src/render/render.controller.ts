import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { ctxOrg } from '../common/ctx';
import { RenderService } from './render.service';
import { PRESETS } from './presets';

@Controller('v1') @UseGuards(AuthGuard)
export class RenderController {
  constructor(private s: RenderService) {}
  @Get('render/presets') presets() { return Object.entries(PRESETS).map(([key, p]) => ({ key, ...p })); }
  @Post('scripts/:id/clips/propose') @HttpCode(200) propose(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.propose(ctxOrg(r), id, b); }
  @Throttle({ default: { limit: 6, ttl: 60_000 } }) @Post('scripts/:id/renders') @HttpCode(202)
  create(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.s.create(ctxOrg(r, 'EDITOR'), r.user.id, id, b); }
  @Get('scripts/:id/renders') list(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.list(ctxOrg(r), id); }
  @Get('assets/:id/download') async download(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Res() res: any) {
    const { asset, data } = await this.s.download(ctxOrg(r), id);
    res.set({ 'Content-Type': asset.mime, 'Content-Disposition': `attachment; filename="${asset.originalName.replace(/[^\w.\-]/g, '_')}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }).send(data);
  }
}
