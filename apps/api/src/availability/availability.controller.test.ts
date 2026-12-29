import 'reflect-metadata';

import { DEFAULT_AVAILABILITY_RULES, type AvailabilityRuleInput } from '@agenda/contracts';
import { INestApplication } from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify, SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';

import { AppModule } from '../app.module.js';
import { TOKEN_VERIFIER, type AuthUser, type TokenVerifier } from '../auth/auth.types.js';
import {
  USERS_REPOSITORY,
  type UserProfile,
  type UsersRepository,
} from '../users/users.repository.js';
import { AVAILABILITY_REPOSITORY, type AvailabilityRepository } from './availability.repository.js';

const TEST_ISSUER = 'https://auth.test.local/realms/agenda';

class InMemoryAvailabilityRepository implements AvailabilityRepository {
  private readonly byUser = new Map<string, AvailabilityRuleInput[]>();

  seedDefaults(userId: string) {
    if (!this.byUser.has(userId)) {
      this.byUser.set(userId, [...DEFAULT_AVAILABILITY_RULES]);
    }
  }

  findByUserId(userId: string): Promise<AvailabilityRuleInput[]> {
    return Promise.resolve(this.byUser.get(userId) ?? []);
  }

  replaceForUser(userId: string, rules: AvailabilityRuleInput[]): Promise<AvailabilityRuleInput[]> {
    const sorted = [...rules].sort(
      (a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
    );
    this.byUser.set(userId, sorted);
    return Promise.resolve(sorted);
  }
}

describe('/me/availability', () => {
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
        };
      },
    };

    const availabilityRepo = new InMemoryAvailabilityRepository();
    const usersRepo: UsersRepository = {
      findOrCreateFromAuth(auth: AuthUser): Promise<UserProfile> {
        availabilityRepo.seedDefaults('user-1');
        return Promise.resolve({
          id: 'user-1',
          keycloakId: auth.sub,
          username: 'demo',
          name: auth.name,
          email: auth.email,
          timezone: 'America/Sao_Paulo',
          slotDurationMin: 30,
          bufferMin: 0,
          minNoticeHours: 2,
          maxDaysAhead: 60,
          blockBrazilianHolidays: false,
        });
      },
      updateProfile() {
        return Promise.reject(new Error('Not implemented'));
      },
      deleteByKeycloakId() {
        return Promise.resolve();
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue(verifier)
      .overrideProvider(USERS_REPOSITORY)
      .useValue(usersRepo)
      .overrideProvider(AVAILABILITY_REPOSITORY)
      .useValue(availabilityRepo)
      .compile();

    app = moduleRef.createNestApplication(new NodeAdapter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function signTestToken() {
    return new SignJWT({ email: 'demo@agenda.local', name: 'Demo User' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setSubject('kc-1')
      .setIssuer(TEST_ISSUER)
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(privateKey);
  }

  it('returns default rules and replaces them atomically via PUT', async () => {
    const token = await signTestToken();

    const getRes = await request(app.getHttpServer())
      .get('/me/availability')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.rules).toHaveLength(5);

    const putRes = await request(app.getHttpServer())
      .put('/me/availability')
      .set('Authorization', `Bearer ${token}`)
      .send({
        rules: [
          { weekday: 1, startTime: '13:00', endTime: '17:00' },
          { weekday: 1, startTime: '09:00', endTime: '12:00' },
        ],
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.rules).toEqual([
      { weekday: 1, startTime: '09:00', endTime: '12:00' },
      { weekday: 1, startTime: '13:00', endTime: '17:00' },
    ]);
  });

  it('rejects overlapping intervals with 400', async () => {
    const token = await signTestToken();

    const res = await request(app.getHttpServer())
      .put('/me/availability')
      .set('Authorization', `Bearer ${token}`)
      .send({
        rules: [
          { weekday: 3, startTime: '09:00', endTime: '13:00' },
          { weekday: 3, startTime: '12:00', endTime: '17:00' },
        ],
      });
    expect(res.status).toBe(400);
  });
});
