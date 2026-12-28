import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { isEmail } from 'class-validator';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { createHash, randomBytes } from 'node:crypto';
import { UsersService } from '../users/users.service';
import { User, UserStatus } from '../users/user.schema';
import { GOOGLE_TICKET_AUDIENCE, GOOGLE_TICKET_TTL_SECONDS, TOKEN_ISSUER } from './auth-token';

export const GOOGLE_CALLBACK_PATH = '/api/auth/google/callback';

interface GoogleOAuth {
  client: OAuth2Client;
  clientId: string;
  redirect: URL;
}

@Injectable()
export class AuthService {
  private googleOAuth?: GoogleOAuth;

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  getGoogleOAuth(): GoogleOAuth | null {
    if (this.googleOAuth) return this.googleOAuth;

    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim();
    const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET')?.trim();
    const redirectUri = this.config.get<string>('GOOGLE_REDIRECT_URI')?.trim();
    if (!clientId || !clientSecret || !redirectUri) return null;

    let redirect: URL;
    try {
      redirect = new URL(redirectUri);
    } catch {
      return null;
    }
    const local = redirect.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(redirect.hostname);
    if (
      (!local && redirect.protocol !== 'https:') ||
      redirect.pathname !== GOOGLE_CALLBACK_PATH ||
      redirect.username || redirect.password || redirect.search || redirect.hash
    ) return null;

    const client = new OAuth2Client({
      clientId,
      clientSecret,
      redirectUri: redirect.href,
      transporterOptions: { timeout: 10_000 },
    });
    this.googleOAuth = { client, clientId, redirect };
    return this.googleOAuth;
  }

  startGoogleLogin(oauth: GoogleOAuth) {
    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const url = oauth.client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      access_type: 'online',
      prompt: 'select_account',
      state,
      nonce,
      code_challenge_method: CodeChallengeMethod.S256,
      code_challenge: challenge,
    });
    return { state, verifier, nonce, url };
  }

  async finishGoogleLogin(oauth: GoogleOAuth, code: string, verifier: string, nonce: string) {
    const { tokens } = await oauth.client.getToken({ code, codeVerifier: verifier });
    if (!tokens.id_token) throw new UnauthorizedException('Google chưa xác minh danh tính');

    const ticket = await oauth.client.verifyIdToken({ idToken: tokens.id_token, audience: oauth.clientId });
    const claims = ticket.getPayload();
    const email = claims?.email?.trim().toLowerCase();
    if (
      !claims?.sub || !email || !isEmail(email) ||
      claims.email_verified !== true || claims.nonce !== nonce
    ) throw new UnauthorizedException('Không thể xác minh tài khoản Google');

    const user = await this.users.findOrLinkGoogleAccount({
      sub: claims.sub,
      email,
      name: claims.name?.trim() || email.slice(0, email.indexOf('@')),
      authoritativeEmail: email.endsWith('@gmail.com') || Boolean(claims.hd),
    });
    this.requireActive(user);

    return this.jwt.signAsync({ sub: user._id.toString() }, {
      audience: GOOGLE_TICKET_AUDIENCE,
      expiresIn: GOOGLE_TICKET_TTL_SECONDS,
    });
  }

  async exchangeGoogleTicket(ticket: string, bindLogin: () => string) {
    let userId: string;
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub?: string }>(ticket, {
        audience: GOOGLE_TICKET_AUDIENCE,
        issuer: TOKEN_ISSUER,
        algorithms: ['HS256'],
      });
      if (typeof sub !== 'string') throw new Error('Invalid subject');
      userId = sub;
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập Google đã hết hạn');
    }

    return this.issueSession(userId, bindLogin);
  }

  async issueSession(userId: string, bindLogin: () => string) {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException('Tài khoản không còn khả dụng');
    this.requireActive(user);
    const id = user._id.toString();
    return {
      access_token: await this.jwt.signAsync({ sub: id, loginBinding: bindLogin() }),
      user: { id, email: user.email, name: user.name, role: user.role, status: user.status },
    };
  }

  private requireActive(user: User) {
    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Tài khoản đã bị khóa hoặc chưa kích hoạt');
    }
  }
}
