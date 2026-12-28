import {
  BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Param, Post,
  Req, Res, UseGuards,
} from '@nestjs/common';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from './authenticated-user';
import { authCookie, bindRecentLogin, readCookie, requireRecentLogin } from './auth-cookies';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CHALLENGE_LIFETIME, PasskeyService } from './passkey.service';

@Controller('auth/passkey')
export class PasskeyController {
  constructor(private readonly keys: PasskeyService, private readonly auth: AuthService) {}

  private ceremony(req: Request, res: Response, step: 'options' | 'verify', user?: AuthenticatedUser) {
    res.set('Cache-Control', 'no-store');
    const site = this.keys.site(req.get('origin'));
    const secure = site.protocol === 'https:';
    if (user) requireRecentLogin(req, secure, user);
    const { name, options } = authCookie(secure, user ? 'register' : 'login');
    if (step === 'options') {
      const flow = randomBytes(32).toString('base64url');
      res.cookie(name, flow, { ...options, maxAge: CHALLENGE_LIFETIME });
      return { site, flow };
    }
    const flow = readCookie(req, name);
    res.clearCookie(name, options);
    if (!flow || !/^[A-Za-z0-9_-]{43}$/.test(flow)) {
      throw new BadRequestException('Yêu cầu xác thực đã hết hạn. Hãy thử lại.');
    }
    return { site, flow };
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.keys.list(user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const site = this.keys.site(req.get('origin'));
    requireRecentLogin(req, site.protocol === 'https:', user);
    return this.keys.remove(user.userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('register/options')
  @HttpCode(200)
  registrationOptions(
    @Req() req: Request, @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthenticatedUser, @Body('name') name: unknown,
  ) {
    const { site, flow } = this.ceremony(req, res, 'options', user);
    return this.keys.registrationOptions(site, flow, user, name);
  }

  @UseGuards(JwtAuthGuard)
  @Post('register/verify')
  register(
    @Req() req: Request, @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthenticatedUser, @Body() response: RegistrationResponseJSON,
  ) {
    const { site, flow } = this.ceremony(req, res, 'verify', user);
    return this.keys.register(site, flow, user.userId, response);
  }

  @Post('login/options')
  @HttpCode(200)
  loginOptions(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { site, flow } = this.ceremony(req, res, 'options');
    return this.keys.loginOptions(site, flow);
  }

  @Post('login/verify')
  @HttpCode(200)
  async login(
    @Req() req: Request, @Res({ passthrough: true }) res: Response,
    @Body() response: AuthenticationResponseJSON,
  ) {
    const { site, flow } = this.ceremony(req, res, 'verify');
    const id = await this.keys.login(site, flow, response);
    return this.auth.issueSession(id, () => bindRecentLogin(res, site.protocol === 'https:'));
  }
}
