import { Body, Controller, Get, Post, Query, Req, Res, UseGuards, HttpCode } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';

@Controller('v1/auth')
export class AuthController {
  constructor(private auth: AuthService) {}
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('register')
  register(@Body() b: unknown) { return this.auth.register(b); }

  @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('login') @HttpCode(200)
  async login(@Body() b: unknown, @Req() req: any, @Res({ passthrough: true }) res: any) {
    const { token, maxAgeMs } = await this.auth.login(b, req.headers['user-agent']);
    res.cookie('bc_session', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: maxAgeMs, path: '/' });
    return { ok: true };
  }
  @Post('verify-email') @HttpCode(200)
  async verify(@Query('token') t: string) { await this.auth.verifyEmail(t); return { ok: true }; }

  @Throttle({ default: { limit: 3, ttl: 60_000 } }) @Post('forgot-password') @HttpCode(200)
  async forgot(@Body() b: any) { await this.auth.requestReset(b?.email); return { ok: true }; }

  @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('reset-password') @HttpCode(200)
  async reset(@Body() b: any) { await this.auth.resetPassword(b?.token, b?.password); return { ok: true }; }

  @UseGuards(AuthGuard) @Get('me')
  me(@Req() req: any) { const { passwordHash, ...u } = req.user; return u; }

  @Post('logout') @HttpCode(200)
  async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    if (req.cookies?.bc_session) await this.auth.logout(req.cookies.bc_session);
    res.clearCookie('bc_session'); return { ok: true };
  }
}
