import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from './authenticated-user';

export function readCookie(request: Request, name: string) {
  const prefix = name + '=';
  return request.headers.cookie?.split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(prefix))
    ?.slice(prefix.length);
}

export function authCookie(secure: boolean, purpose: string) {
  const options: CookieOptions = { httpOnly: true, path: '/', secure, sameSite: 'strict' };
  return { name: (secure ? '__Host-' : '') + 'planning_' + purpose, options };
}

const RECENT_LOGIN_SECONDS = 300;

// A bearer token alone must not be sufficient to add a permanent sign-in method.
export function bindRecentLogin(response: Response, secure: boolean) {
  const { name, options } = authCookie(secure, 'recent');
  const proof = randomBytes(32).toString('base64url');
  response.cookie(name, proof, { ...options, maxAge: RECENT_LOGIN_SECONDS * 1000 });
  return createHash('sha256').update(proof).digest('base64url');
}

export function requireRecentLogin(request: Request, secure: boolean, user: AuthenticatedUser) {
  const proof = readCookie(request, authCookie(secure, 'recent').name);
  if (!proof || !user.issuedAt || Date.now() >= (user.issuedAt + RECENT_LOGIN_SECONDS) * 1000 ||
      createHash('sha256').update(proof).digest('base64url') !== user.loginBinding) {
    throw new ForbiddenException({
      code: 'REAUTH_REQUIRED',
      message: 'Vui lòng đăng nhập lại để quản lý khóa.',
    });
  }
}
