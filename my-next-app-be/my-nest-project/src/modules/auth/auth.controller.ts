import {
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import { AuthService } from './auth.service';
import { GOOGLE_TICKET_TTL_SECONDS } from './auth-token';

const FLOW_TTL_MS = 10 * 60 * 1000;

function cookieSettings(redirect: URL, purpose: 'flow' | 'ticket') {
  const secure = redirect.protocol === 'https:';
  const name = (secure ? '__Host-' : '') + 'peak_google_' + purpose;
  const options: CookieOptions = {
    httpOnly: true,
    path: '/',
    secure,
    sameSite: purpose === 'flow' ? 'lax' : 'strict',
  };
  return { name, options };
}

function readCookie(request: Request, name: string) {
  const prefix = name + '=';
  return request.headers.cookie?.split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(prefix))
    ?.slice(prefix.length);
}

function sameState(received: unknown, expected: string) {
  if (typeof received !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(received)) return false;
  const first = Buffer.from(received);
  const second = Buffer.from(expected);
  return first.length === second.length && timingSafeEqual(first, second);
}

@Controller('auth/google')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  start(@Res() response: Response) {
    this.preventCaching(response);
    const oauth = this.auth.getGoogleOAuth();
    if (!oauth) return this.redirect(response, 'unavailable');

    const { state, verifier, nonce, url } = this.auth.startGoogleLogin(oauth);
    const flow = cookieSettings(oauth.redirect, 'flow');
    const ticket = cookieSettings(oauth.redirect, 'ticket');
    response.clearCookie(ticket.name, ticket.options);
    response.cookie(flow.name, [state, verifier, nonce].join('.'), { ...flow.options, maxAge: FLOW_TTL_MS });
    response.redirect(303, url);
  }

  @Get('callback')
  async callback(
    @Req() request: Request,
    @Res() response: Response,
    @Query('state') state: unknown,
    @Query('code') code: unknown,
    @Query('error') error: unknown,
  ) {
    this.preventCaching(response);
    const oauth = this.auth.getGoogleOAuth();
    if (!oauth) return this.redirect(response, 'unavailable');

    const flow = cookieSettings(oauth.redirect, 'flow');
    const saved = readCookie(request, flow.name)?.split('.');
    response.clearCookie(flow.name, flow.options);
    if (!saved || saved.length !== 3 || !sameState(state, saved[0])) return this.redirect(response, 'expired');
    if (error === 'access_denied') return this.redirect(response, 'cancelled');
    if (typeof code !== 'string' || !code) return this.redirect(response, 'failed');

    try {
      const credential = await this.auth.finishGoogleLogin(oauth, code, saved[1], saved[2]);
      const ticket = cookieSettings(oauth.redirect, 'ticket');
      response.cookie(ticket.name, credential, { ...ticket.options, maxAge: GOOGLE_TICKET_TTL_SECONDS * 1000 });
      this.redirect(response, 'ready');
    } catch (error) {
      if (error instanceof ForbiddenException) return this.redirect(response, 'blocked');
      if (error instanceof ConflictException) return this.redirect(response, 'conflict');
      this.redirect(response, 'failed');
    }
  }

  @Post('session')
  @HttpCode(200)
  session(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    this.preventCaching(response);
    const oauth = this.auth.getGoogleOAuth();
    if (!oauth) throw new ServiceUnavailableException('Google Sign-In chưa được cấu hình');
    if (request.get('origin') !== oauth.redirect.origin) throw new ForbiddenException();

    const ticket = cookieSettings(oauth.redirect, 'ticket');
    const credential = readCookie(request, ticket.name);
    response.clearCookie(ticket.name, ticket.options);
    if (!credential) throw new UnauthorizedException('Phiên đăng nhập Google đã hết hạn');
    return this.auth.exchangeGoogleTicket(credential);
  }

  private redirect(response: Response, status: string) {
    response.redirect(303, '/login?google=' + status);
  }

  private preventCaching(response: Response) {
    response.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  }
}
