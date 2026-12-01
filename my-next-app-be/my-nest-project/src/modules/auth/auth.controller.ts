import {
  Body,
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

function cookieSettings(redirect: URL, purpose: 'flow' | 'ticket', state?: string) {
  const secure = redirect.protocol === 'https:';
  const name = (secure ? '__Host-' : '') + 'peak_google_' + purpose + (state ? '_' + state : '');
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

function isState(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}

function sameState(received: string, expected: string) {
  const first = Buffer.from(received);
  const second = Buffer.from(expected);
  return first.length === second.length && timingSafeEqual(first, second);
}

@Controller('auth/google')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  start(@Req() request: Request, @Res() response: Response) {
    this.preventCaching(response);
    const oauth = this.auth.getGoogleOAuth();
    if (!oauth) return this.redirect(response, 'unavailable');
    if (request.get('host')?.toLowerCase() !== oauth.redirect.host) {
      return response.redirect(303, new URL('/api/auth/google', oauth.redirect.origin).href);
    }

    const { state, verifier, nonce, url } = this.auth.startGoogleLogin(oauth);
    const flow = cookieSettings(oauth.redirect, 'flow', state);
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

    if (!isState(state)) return this.redirect(response, 'expired');
    let flow = cookieSettings(oauth.redirect, 'flow', state);
    let cookie = readCookie(request, flow.name);
    // Accept an in-flight login started immediately before this deployment.
    if (!cookie) {
      flow = cookieSettings(oauth.redirect, 'flow');
      cookie = readCookie(request, flow.name);
    }
    const saved = cookie?.split('.');
    if (!saved || saved.length !== 3 || !sameState(state, saved[0])) return this.redirect(response, 'expired');
    response.clearCookie(flow.name, flow.options);
    if (error === 'access_denied') return this.redirect(response, 'cancelled');
    if (typeof code !== 'string' || !code) return this.redirect(response, 'failed');

    try {
      const credential = await this.auth.finishGoogleLogin(oauth, code, saved[1], saved[2]);
      const ticket = cookieSettings(oauth.redirect, 'ticket', state);
      response.cookie(ticket.name, credential, { ...ticket.options, maxAge: GOOGLE_TICKET_TTL_SECONDS * 1000 });
      response.redirect(303, '/login?' + new URLSearchParams({ google: 'ready', flow: state }));
    } catch (error) {
      if (error instanceof ForbiddenException) return this.redirect(response, 'blocked');
      if (error instanceof ConflictException) return this.redirect(response, 'conflict');
      this.redirect(response, 'failed');
    }
  }

  @Post('session')
  @HttpCode(200)
  session(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body('flow') flow: unknown,
  ) {
    this.preventCaching(response);
    const oauth = this.auth.getGoogleOAuth();
    if (!oauth) throw new ServiceUnavailableException('Google Sign-In chưa được cấu hình');
    if (request.get('origin') !== oauth.redirect.origin) throw new ForbiddenException();

    if (flow !== undefined && !isState(flow)) throw new UnauthorizedException('Phiên đăng nhập Google đã hết hạn');
    const ticket = cookieSettings(oauth.redirect, 'ticket', flow);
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
