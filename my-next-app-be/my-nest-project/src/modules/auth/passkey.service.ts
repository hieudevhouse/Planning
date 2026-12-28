import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse,
  verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { isObjectIdOrHexString, Model } from 'mongoose';
import { createHash } from 'node:crypto';
import type { AuthenticatedUser } from './authenticated-user';
import { Passkey, PasskeyChallenge } from './passkey.schema';

export const CHALLENGE_LIFETIME = 180_000;
const INVALID_LOGIN = 'Không thể xác thực khóa. Hãy thử lại hoặc đăng nhập với Google.';

function userHandle(id: string) {
  return createHash('sha256').update('planning:' + id).digest();
}

function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,1366}$/.test(id);
}

@Injectable()
export class PasskeyService {
  constructor(
    @InjectModel(Passkey.name) private readonly keys: Model<Passkey>,
    @InjectModel(PasskeyChallenge.name) private readonly flows: Model<PasskeyChallenge>,
    private readonly config: ConfigService,
  ) {}

  site(origin?: string) {
    // The deployment's canonical URL must never come from an untrusted Host header.
    const configured = this.config.get<string>('GOOGLE_REDIRECT_URI')?.trim();
    if (!configured || !URL.canParse(configured)) throw new ServiceUnavailableException('Chưa cấu hình tên miền đăng nhập.');
    const url = new URL(configured);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) {
      throw new ServiceUnavailableException('Khóa đăng nhập yêu cầu HTTPS hoặc localhost.');
    }
    if (origin !== url.origin) throw new ForbiddenException('Hãy mở Planning trên đúng tên miền đăng nhập.');
    return url;
  }

  async list(userId: string) {
    return this.keys.find({ userId }).select('name createdAt lastUsedAt').sort({ createdAt: -1 }).lean();
  }

  async remove(userId: string, id: string) {
    if (!isObjectIdOrHexString(id) || !(await this.keys.deleteOne({ _id: id, userId })).deletedCount) {
      throw new NotFoundException('Không tìm thấy khóa đăng nhập.');
    }
  }

  private async consume(flow: string, purpose: 'register' | 'login', userId?: string) {
    // Atomic consumption across Vercel instances. TTL cleanup can lag behind expiry.
    const saved = await this.flows.findOneAndDelete({
      _id: flow, purpose, ...(userId && { userId }), expiresAt: { $gt: new Date() },
    });
    if (!saved) throw new BadRequestException('Yêu cầu xác thực đã hết hạn. Hãy thử lại.');
    return saved;
  }

  async registrationOptions(site: URL, flow: string, user: AuthenticatedUser, name: unknown) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 60) {
      throw new BadRequestException('Tên khóa cần có từ 1 đến 60 ký tự.');
    }
    const existing = await this.keys.find({ userId: user.userId }).select('credentialId').lean();
    const options = await generateRegistrationOptions({
      rpName: 'Planning', rpID: site.hostname,
      userName: user.email, userID: userHandle(user.userId),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: existing.map(key => ({ id: key.credentialId })),
      timeout: 120_000,
    });
    await this.flows.create({
      _id: flow, purpose: 'register', userId: user.userId, name: name.trim(),
      challenge: options.challenge, expiresAt: new Date(Date.now() + CHALLENGE_LIFETIME),
    });
    return options;
  }

  async register(site: URL, flow: string, userId: string, response: RegistrationResponseJSON) {
    const saved = await this.consume(flow, 'register', userId);
    const failure = new BadRequestException('Không thể xác minh khóa đăng nhập mới.');
    if (!validId(response?.id) || response.clientExtensionResults?.credProps?.rk === false) throw failure;
    const result = await verifyRegistrationResponse({
      response, expectedChallenge: saved.challenge, expectedRPID: site.hostname,
      expectedOrigin: site.origin, requireUserVerification: true,
    }).catch(() => { throw failure; });
    if (!result.verified || result.registrationInfo.credential.id !== response.id) throw failure;

    const { id, publicKey, counter, transports } = result.registrationInfo.credential;
    try {
      await this.keys.init();
      const key = await this.keys.create({
        userId, credentialId: id, publicKey: Buffer.from(publicKey), counter,
        transports: Array.isArray(transports) ? transports.filter(t => typeof t === 'string') : [],
        name: saved.name,
      });
      return { _id: key._id, name: key.name, createdAt: key.createdAt };
    } catch (error) {
      if (error?.code === 11000) throw new ConflictException('Khóa này đã được đăng ký.');
      throw error;
    }
  }

  async loginOptions(site: URL, flow: string) {
    const options = await generateAuthenticationOptions({
      rpID: site.hostname, userVerification: 'required', timeout: 120_000,
    });
    await this.flows.create({
      _id: flow, purpose: 'login', challenge: options.challenge,
      expiresAt: new Date(Date.now() + CHALLENGE_LIFETIME),
    });
    return options;
  }

  async login(site: URL, flow: string, response: AuthenticationResponseJSON) {
    const saved = await this.consume(flow, 'login');
    const failure = new UnauthorizedException(INVALID_LOGIN);
    if (!validId(response?.id)) throw failure;
    const key = await this.keys.findOne({ credentialId: response.id });
    if (!key || response.response?.userHandle !== userHandle(key.userId.toString()).toString('base64url')) {
      throw failure;
    }
    const result = await verifyAuthenticationResponse({
      response, expectedChallenge: saved.challenge, expectedRPID: site.hostname,
      expectedOrigin: site.origin, requireUserVerification: true,
      credential: { id: key.credentialId, publicKey: new Uint8Array(key.publicKey), counter: key.counter },
    }).catch(() => { throw failure; });
    if (!result.verified) throw failure;

    const updated = await this.keys.updateOne(
      { _id: key._id, counter: key.counter },
      { $set: { counter: result.authenticationInfo.newCounter, lastUsedAt: new Date() } },
    );
    if (!updated.matchedCount) throw failure;
    return key.userId.toString();
  }
}
