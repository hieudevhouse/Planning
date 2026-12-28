import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../../users/users.service';
import { UserStatus } from '../../users/user.schema';
import { readRequiredEnv } from '../../../config/environment';
import { API_TOKEN_AUDIENCE, TOKEN_ISSUER } from '../auth-token';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly usersService: UsersService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: readRequiredEnv(configService, 'JWT_SECRET'),
      audience: API_TOKEN_AUDIENCE,
      issuer: TOKEN_ISSUER,
      algorithms: ['HS256'],
    });
  }

  async validate(payload: { sub: string; iat?: number; loginBinding?: string }) {
    const user = await this.usersService.findById(payload.sub);

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User is unavailable');
    }

    return {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      issuedAt: payload.iat,
      loginBinding: payload.loginBinding,
    };
  }
}
