import 'reflect-metadata';

import { INestApplication } from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify, SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';

import { AppModule } from '../app.module.js';
import { TOKEN_VERIFIER, type AuthUser, type TokenVerifier } from '../auth/auth.types.js';
import {
  normalizeUsername,
  USERS_REPOSITORY,
  type UpdateUserProfileInput,
  type UserProfile,
  type UsersRepository,
} from './users.repository.js';

const TEST_ISSUER = 'https://auth.test.local/realms/agenda';

class InMemoryUsersRepository implements UsersRepository {
  private readonly byKeycloakId = new Map<string, UserProfile>();
  private counter = 0;

  findOrCreateFromAuth(auth: AuthUser): Promise<UserProfile> {
    const existing = this.byKeycloakId.get(auth.sub);
    if (existing) {
      return Promise.resolve(existing);
    }

    this.counter += 1;
    const profile: UserProfile = {
      id: `user-${this.counter}`,
      keycloakId: auth.sub,
      username: normalizeUsername(auth.preferredUsername ?? auth.email.split('@')[0] ?? 'user'),
      name: auth.name,
      email: auth.email,
      timezone: 'America/Sao_Paulo',
      slotDurationMin: 30,
      bufferMin: 0,
      minNoticeHours: 2,
      maxDaysAhead: 60,
      blockBrazilianHolidays: false,
    };
    this.byKeycloakId.set(auth.sub, profile);
    return Promise.resolve(profile);
  }

  updateProfile(keycloakId: string, input: UpdateUserProfileInput): Promise<UserProfile> {
    const existing = this.byKeycloakId.get(keycloakId);
    if (!existing) {
      return Promise.reject(new Error('User not found'));
    }

    const updated: UserProfile = {
      ...existing,
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.slotDurationMin !== undefined ? { slotDurationMin: input.slotDurationMin } : {}),
      ...(input.bufferMin !== undefined ? { bufferMin: input.bufferMin } : {}),
      ...(input.minNoticeHours !== undefined ? { minNoticeHours: input.minNoticeHours } : {}),
      ...(input.maxDaysAhead !== undefined ? { maxDaysAhead: input.maxDaysAhead } : {}),
      ...(input.blockBrazilianHolidays !== undefined
        ? { blockBrazilianHolidays: input.blockBrazilianHolidays }
        : {}),
    };
    this.byKeycloakId.set(keycloakId, updated);
    return Promise.resolve(updated);
  }

  deleteByKeycloakId(keycloakId: string): Promise<void> {
    this.byKeycloakId.delete(keycloakId);
    return Promise.resolve();
  }
}

describe('/me (with in-memory RSA JWKS)', () => {
  let app: INestApplication;
  let privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

  beforeAll(async () => {
    const keyPair = await generateKeyPair('RS256');
    privateKey = keyPair.privateKey;
    const jwk = await exportJWK(keyPair.publicKey);
    const localJwks = createLocalJWKSet({ keys: [{ ...jwk, kid: 'test-key', alg: 'RS256' }] });

    const verifier: TokenVerifier = {
      async verify(token: string) {
        const { payload } = await jwtVerify(token, localJwks, { issuer: TEST_ISSUER });
        return {
          sub: String(payload.sub),
          email: String(payload.email),
          name: String(payload.name),
          preferredUsername:
            typeof payload.preferred_username === 'string' ? payload.preferred_username : undefined,
        };
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue(verifier)
      .overrideProvider(USERS_REPOSITORY)
      .useValue(new InMemoryUsersRepository())
      .compile();

    app = moduleRef.createNestApplication(new NodeAdapter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function signTestToken(sub: string, email: string, username: string) {
    return new SignJWT({ email, name: 'Demo User', preferred_username: username })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setSubject(sub)
      .setIssuer(TEST_ISSUER)
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(privateKey);
  }

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app.getHttpServer()).get('/me');
    expect(res.status).toBe(401);
  });

  it('auto-provisions user on first GET /me and persists PATCH /me', async () => {
    const token = await signTestToken('kc-123', 'demo@agenda.local', 'Demo.User');

    const getRes = await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(getRes.body).toMatchObject({
      keycloakId: 'kc-123',
      username: 'demo-user',
      email: 'demo@agenda.local',
      slotDurationMin: 30,
    });

    const patchRes = await request(app.getHttpServer())
      .patch('/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'fabio', slotDurationMin: 45 })
      .expect(200);

    expect(patchRes.body).toMatchObject({
      username: 'fabio',
      slotDurationMin: 45,
    });
  });

  it('rejects invalid PATCH /me payload with 400', async () => {
    const token = await signTestToken('kc-456', 'bad@agenda.local', 'bad-user');

    const res = await request(app.getHttpServer())
      .patch('/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'INVALID USERNAME!' });
    expect(res.status).toBe(400);
  });

  it('resets scheduling settings to defaults and deletes the account', async () => {
    const token = await signTestToken('kc-789', 'reset@agenda.local', 'reset-user');

    await request(app.getHttpServer())
      .patch('/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ slotDurationMin: 60, bufferMin: 15, blockBrazilianHolidays: true });

    const resetRes = await request(app.getHttpServer())
      .post('/me/settings/reset')
      .set('Authorization', `Bearer ${token}`);
    expect(resetRes.status).toBe(201);
    expect(resetRes.body).toMatchObject({
      timezone: 'America/Sao_Paulo',
      slotDurationMin: 30,
      bufferMin: 0,
      minNoticeHours: 2,
      maxDaysAhead: 60,
      blockBrazilianHolidays: false,
    });

    const delRes = await request(app.getHttpServer())
      .delete('/me')
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(204);
  });
});
