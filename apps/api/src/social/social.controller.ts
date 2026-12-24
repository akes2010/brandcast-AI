import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { ctxOrg } from '../common/ctx';
import { SocialService } from './social.service';

@Controller('v1/social') @UseGuards(AuthGuard)
export class SocialController {
  constructor(private s: SocialService) {}
  @Get('platforms') platforms() { return this.s.platforms(); }
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('connect') @HttpCode(200) connect(@Req() r: any, @Body() b: any) { return this.s.startConnect(ctxOrg(r, 'ADMIN'), r.user.id, String(b?.platform)); }
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('callback') @HttpCode(200)
  callback(@Req() r: any, @Body() b: any) { if (typeof b?.state !== 'string' || typeof b?.code !== 'string') throw new BadRequestException('state and code required'); return this.s.finishConnect(ctxOrg(r, 'ADMIN'), r.user.id, b.state, b.code); }
  @Get('connections') connections(@Req() r: any) { return this.s.connections(ctxOrg(r)); }
  @Delete('connections/:id') @HttpCode(204) disconnect(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.disconnect(ctxOrg(r, 'ADMIN'), r.user.id, id); }
  @Throttle({ default: { limit: 20, ttl: 60_000 } }) @Post('publish') publish(@Req() r: any, @Body() b: unknown) { return this.s.createPublish(ctxOrg(r, 'EDITOR'), r.user.id, b); }
  @Get('publish') list(@Req() r: any) { return this.s.list(ctxOrg(r)); }
  @Post('publish/:id/cancel') @HttpCode(200) cancel(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.cancel(ctxOrg(r, 'EDITOR'), id); }
  @Get('publish/:id/package') pkg(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.s.manualPackage(ctxOrg(r), id); }
}
