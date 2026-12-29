import 'reflect-metadata';

import type { DateOverrideInput, DateOverrideRecord } from '@agenda/contracts';
import { INestApplication, NotFoundException } from '@nestjs/common';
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
import { OVERRIDES_REPOSITORY, type OverridesRepository } from './overrides.repository.js';

const TEST_ISSUER = 'https://auth.test.local/realms/agenda';

class InMemoryOverridesRepository implements OverridesRepository {
  private readonly byDate = new Map<string, DateOverrideRecord>();
  private counter = 0;

  findByUserId(): Promise<DateOverrideRecord[]> {
    return Promise.resolve([...this.byDate.values()].sort((a, b) => a.date.localeCompare(b.date)));
  }

  upsert(_userId: string, input: DateOverrideInput): Promise<DateOverrideRecord> {
    const existing = this.byDate.get(input.date);
    const id = existing?.id ?? `ov-${(this.counter += 1)}`;
    const record: DateOverrideRecord = {
      id,
      date: input.date,
      isBlocked: input.isBlocked,
      startTime: input.isBlocked ? null : (input.startTime ?? null),
      endTime: input.isBlocked ? null : (input.endTime ?? null),
      label: input.label ?? null,
    };
    this.byDate.set(input.date, record);
    return Promise.resolve(record);
  }

  deleteOwned(_userId: string, id: string): Promise<void> {
    for (const [date, record] of this.byDate.entries()) {
      if (record.id === id) {
        this.byDate.delete(date);
        return Promise.resolve();
      }
    }
    return Promise.reject(new NotFoundException('Override not found'));
  }
}

describe('/me/overrides', () => {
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

    const usersRepo: UsersRepository = {
      findOrCreateFromAuth(auth: AuthUser): Promise<UserProfile> {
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
          blockBrazilianHolidays: true,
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
      .overrideProvider(OVERRIDES_REPOSITORY)
      .useValue(new InMemoryOverridesRepository())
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

  it('upserts, lists with holidays, validates special hours, and deletes', async () => {
    const token = await signTestToken();

    const invalid = await request(app.getHttpServer())
      .put('/me/overrides')
      .set('Authorization', `Bearer ${token}`)
      .send({ date: '2026-12-30', isBlocked: false, startTime: '17:00', endTime: '09:00' });
    expect(invalid.status).toBe(400);

    const created = await request(app.getHttpServer())
      .put('/me/overrides')
      .set('Authorization', `Bearer ${token}`)
      .send({ date: '2026-12-30', isBlocked: true, label: 'Year-end break' });
    expect(created.status).toBe(200);
    expect(created.body.label).toBe('Year-end break');

    const listed = await request(app.getHttpServer())
      .get('/me/overrides')
      .set('Authorization', `Bearer ${token}`);
    expect(listed.status).toBe(200);
    expect(listed.body.blockBrazilianHolidays).toBe(true);
    expect(listed.body.overrides).toHaveLength(1);
    expect(listed.body.holidays.length).toBeGreaterThan(10);

    const del = await request(app.getHttpServer())
      .delete(`/me/overrides/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);
  });
});
