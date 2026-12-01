import { Test, TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getConnectionToken } from '@nestjs/mongoose';
import { LoginTicket } from 'google-auth-library';
import { createConnection, Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApi } from '../src/http';
import { AuthService } from '../src/modules/auth/auth.service';
import { User, UserRole, UserStatus } from '../src/modules/users/user.schema';
import { UsersService } from '../src/modules/users/users.service';

const origin = 'http://localhost:3000';
const appHost = new URL(origin).host;
const redirectUri = origin + '/api/auth/google/callback';
const clientId = 'test-client.apps.googleusercontent.com';

describe('App HTTP API (e2e)', () => {
  let app: INestApplication<App>;
  let auth: AuthService;
  let users: UsersService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({
        JWT_SECRET: 'app-e2e-only',
        MONGO_URI: 'mongodb://127.0.0.1:27017/app-e2e',
        GOOGLE_CLIENT_ID: clientId,
        GOOGLE_CLIENT_SECRET: 'fake-secret',
        GOOGLE_REDIRECT_URI: redirectUri,
      }))
      .overrideProvider(getConnectionToken())
      .useValue(createConnection())
      .compile();

    auth = moduleFixture.get(AuthService);
    users = moduleFixture.get(UsersService);
    app = moduleFixture.createNestApplication();
    configureApi(app);
    await app.init();
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await app?.close();
  });

  it('serves the health check under the deployment API prefix', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { status: 'ok' });
  });

  it('requires authentication to read the user list', () => {
    return request(app.getHttpServer()).get('/api/users').expect(401);
  });

  it.each(['login', 'register'])('has no password endpoint for %s', (path) => {
    return request(app.getHttpServer())
      .post('/api/auth/' + path)
      .send({})
      .expect(404);
  });

  it('redirects an alternate host before issuing an OAuth flow cookie', async () => {
    const start = await request(app.getHttpServer()).get('/api/auth/google').set('Host', 'planning-preview.example')
      .expect(303).expect('Location', origin + '/api/auth/google');
    expect(start.headers['set-cookie']).toBeUndefined();
  });

  it('uses a short-lived browser state and rejects a cancelled callback safely', async () => {
    const browser = request.agent(app.getHttpServer());
    const start = await browser.get('/api/auth/google').set('Host', appHost).expect(303);
    const google = new URL(start.headers.location as string);
    expect(google.origin).toBe('https://accounts.google.com');
    expect(google.searchParams.get('redirect_uri')).toBe(redirectUri);
    expect(google.searchParams.get('code_challenge_method')).toBe('S256');
    expect(google.searchParams.get('client_secret')).toBeNull();
    expect(start.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringMatching(/peak_google_flow_[A-Za-z0-9_-]{43}=.*HttpOnly.*SameSite=Lax/)]));
    await browser.get('/api/auth/google/callback')
      .query({ state: google.searchParams.get('state'), error: 'access_denied' })
      .expect(303).expect('Location', '/login?google=cancelled');
    await browser.get('/api/auth/google/callback')
      .query({ state: google.searchParams.get('state'), code: 'not-used' })
      .expect(303).expect('Location', '/login?google=expired');
  });

  it('keeps simultaneous Google sign-ins independent even if a stale callback arrives', async () => {
    const browser = request.agent(app.getHttpServer());
    const first = await browser.get('/api/auth/google').set('Host', appHost).expect(303);
    const second = await browser.get('/api/auth/google').set('Host', appHost).expect(303);
    const states = [first, second].map(start => new URL(start.headers.location as string).searchParams.get('state'));
    await browser.get('/api/auth/google/callback').query({ state: 'a'.repeat(43), error: 'access_denied' })
      .expect(303).expect('Location', '/login?google=expired');
    for (const state of states) {
      await browser.get('/api/auth/google/callback').query({ state, error: 'access_denied' })
        .expect(303).expect('Location', '/login?google=cancelled');
    }
  });

  it('exchanges a verified Google identity for an application session', async () => {
    const browser = request.agent(app.getHttpServer());
    const start = await browser.get('/api/auth/google').set('Host', appHost).expect(303);
    const google = new URL(start.headers.location as string);
    const state = google.searchParams.get('state')!;
    const nonce = google.searchParams.get('nonce')!;
    const provider = auth.getGoogleOAuth()!.client;
    const user = {
      _id: new Types.ObjectId(),
      email: 'planner@gmail.com',
      name: 'Google User',
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
    } as User;

    const token = jest.spyOn(provider, 'getToken').mockImplementationOnce(async () => ({
      tokens: { id_token: 'test-google-id-token' },
      res: null,
    }));
    const verification = jest.spyOn(provider, 'verifyIdToken').mockImplementationOnce(async () => (
      new LoginTicket(undefined, {
        sub: 'google-subject',
        aud: clientId,
        iss: 'https://accounts.google.com',
        iat: 0,
        exp: 10,
        email: user.email,
        email_verified: true,
        name: user.name,
        nonce,
      })
    ));
    const link = jest.spyOn(users, 'findOrLinkGoogleAccount').mockResolvedValueOnce(user);
    jest.spyOn(users, 'findById').mockResolvedValue(user);

    const callback = await browser.get('/api/auth/google/callback').query({ state, code: 'test-code' })
      .expect(303).expect('Location', '/login?google=ready&flow=' + state);
    expect(token).toHaveBeenCalledWith({ code: 'test-code', codeVerifier: expect.any(String) });
    expect(verification).toHaveBeenCalledWith({ idToken: 'test-google-id-token', audience: clientId });
    expect(link).toHaveBeenCalledWith({
      sub: 'google-subject', email: user.email, name: user.name, authoritativeEmail: true,
    });
    expect(callback.headers.location).not.toContain('token');

    await browser.get('/api/auth/google').set('Host', appHost).expect(303);
    await browser.post('/api/auth/google/session').set('Origin', 'https://other.example').send({ flow: state }).expect(403);
    await browser.post('/api/auth/google/session').set('Origin', origin).send({ flow: 'a'.repeat(43) }).expect(401);
    const session = await browser.post('/api/auth/google/session').set('Origin', origin).send({ flow: state }).expect(200);
    const { access_token, user: signedInUser } = session.body as {
      access_token: string;
      user: { id: string; email: string };
    };
    expect(signedInUser).toMatchObject({ id: user._id.toString(), email: user.email });
    expect(typeof access_token).toBe('string');

    await browser.get('/api/users/' + user._id.toString())
      .set('Authorization', 'Bearer ' + access_token).expect(200);
    await browser.post('/api/auth/google/session').set('Origin', origin).send({ flow: state }).expect(401);
  });
});
