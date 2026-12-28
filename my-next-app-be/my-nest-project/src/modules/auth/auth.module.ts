import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { MongooseModule } from '@nestjs/mongoose';
import { Passkey, PasskeySchema, PasskeyChallenge, PasskeyChallengeSchema } from './passkey.schema';
import { PasskeyService } from './passkey.service';
import { PasskeyController } from './passkey.controller';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersModule } from '../users/users.module';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { readRequiredEnv } from '../../config/environment';
import { API_TOKEN_AUDIENCE, TOKEN_ISSUER } from './auth-token';

@Module({
  imports: [
    UsersModule,
    MongooseModule.forFeature([
      { name: Passkey.name, schema: PasskeySchema },
      { name: PasskeyChallenge.name, schema: PasskeyChallengeSchema },
    ]),
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: readRequiredEnv(configService, 'JWT_SECRET'),
        signOptions: {
          audience: API_TOKEN_AUDIENCE,
          issuer: TOKEN_ISSUER,
          expiresIn: '3d',
        },
      }),
    }),
  ],
  controllers: [AuthController, PasskeyController],
  providers: [AuthService, PasskeyService, JwtStrategy, JwtAuthGuard],
  exports: [AuthService, JwtAuthGuard, JwtModule],
})
export class AuthModule {}
