import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import { ctxOrg } from '../common/ctx';
import { JobsService } from './jobs.service';
import { PresentersService } from '../presenters/presenters.service';

@Controller('v1') @UseGuards(AuthGuard)
export class ProductionController {
  constructor(private j: JobsService, private p: PresentersService) {}
  @Get('presenters') presenters(@Req() r: any) { return this.p.list(ctxOrg(r)); }
  @Post('presenters') addPresenter(@Req() r: any, @Body() b: unknown) { return this.p.create(ctxOrg(r, 'EDITOR'), b); }
  @Patch('presenters/:id') editPresenter(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.p.update(ctxOrg(r, 'EDITOR'), id, b); }
  @Delete('presenters/:id') @HttpCode(204) delPresenter(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.p.remove(ctxOrg(r, 'EDITOR'), id); }

  @Throttle({ default: { limit: 20, ttl: 60_000 } }) @Post('scripts/:id/production/estimate') @HttpCode(200)
  estimate(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.j.estimate(ctxOrg(r, 'VIEWER'), id, b); }
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('scripts/:id/production') @HttpCode(202)
  submit(@Req() r: any, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.j.submit(ctxOrg(r, 'EDITOR'), r.user.id, id, b); }
  @Get('scripts/:id/jobs') jobs(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.j.list(ctxOrg(r), id); }
  @Post('jobs/:id/cancel') @HttpCode(200) cancel(@Req() r: any, @Param('id', ParseUUIDPipe) id: string) { return this.j.cancel(ctxOrg(r, 'EDITOR'), id); }
}
