import 'reflect-metadata';

import type {
  BookingConfirmation,
  BookingScope,
  CreateBookingInput,
  HostBookingItem,
  ManagedBooking,
  RescheduleBookingInput,
} from '@agenda/contracts';
import { ConflictException, INestApplication, NotFoundException } from '@nestjs/common';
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
import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

const TEST_ISSUER = 'https://auth.test.local/realms/agenda';

class InMemoryHostBookingsRepository implements BookingsRepository {
  private readonly items: HostBookingItem[] = [
    {
      id: 'bk-upcoming',
      startUtc: new Date(Date.now() + 86_400_000).toISOString(),
      endUtc: new Date(Date.now() + 88_200_000).toISOString(),
      guestName: 'Future Guest',
      guestEmail: 'future@example.com',
      notes: 'Catch up',
      status: 'CONFIRMED',
      manageToken: 'tok-1',
    },
    {
      id: 'bk-past',
      startUtc: new Date(Date.now() - 86_400_000).toISOString(),
      endUtc: new Date(Date.now() - 84_600_000).toISOString(),
      guestName: 'Past Guest',
      guestEmail: 'past@example.com',
      notes: null,
      status: 'CONFIRMED',
      manageToken: 'tok-2',
    },
  ];

  createWithLock(_u: string, _i: CreateBookingInput): Promise<BookingConfirmation> {
    return Promise.reject(new Error('Not implemented'));
  }

  findByManageToken(): Promise<ManagedBooking | null> {
    return Promise.resolve(null);
  }

  cancelByManageToken(): Promise<ManagedBooking> {
    return Promise.reject(new Error('Not implemented'));
  }

  rescheduleByManageToken(_t: string, _i: RescheduleBookingInput): Promise<ManagedBooking> {
    return Promise.reject(new Error('Not implemented'));
  }

  findByHostAndScope(_userId: string, scope: BookingScope, now: Date): Promise<HostBookingItem[]> {
    return Promise.resolve(
      this.items.filter((item) => {
        if (scope === 'cancelled') return item.status === 'CANCELLED';
        if (scope === 'past') return item.status === 'CONFIRMED' && new Date(item.startUtc) < now;
        return item.status === 'CONFIRMED' && new Date(item.startUtc) >= now;
      }),
    );
  }

  cancelByHost(_userId: string, bookingId: string): Promise<HostBookingItem> {
    const found = this.items.find((i) => i.id === bookingId);
    if (!found) return Promise.reject(new NotFoundException('Booking not found'));
    if (found.status === 'CANCELLED') {
      return Promise.reject(new ConflictException('Booking is already cancelled'));
    }
    found.status = 'CANCELLED';
    return Promise.resolve(found);
  }
}

describe('/me/bookings', () => {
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
      .overrideProvider(BOOKINGS_REPOSITORY)
      .useValue(new InMemoryHostBookingsRepository())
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

  it('lists bookings by scope and cancels owned booking', async () => {
    const token = await signTestToken();

    const unauth = await request(app.getHttpServer()).get('/me/bookings');
    expect(unauth.status).toBe(401);

    const upcoming = await request(app.getHttpServer())
      .get('/me/bookings?scope=upcoming')
      .set('Authorization', `Bearer ${token}`);
    expect(upcoming.status).toBe(200);
    expect(upcoming.body.bookings).toHaveLength(1);
    expect(upcoming.body.bookings[0].id).toBe('bk-upcoming');

    const past = await request(app.getHttpServer())
      .get('/me/bookings?scope=past')
      .set('Authorization', `Bearer ${token}`);
    expect(past.status).toBe(200);
    expect(past.body.bookings).toHaveLength(1);
    expect(past.body.bookings[0].id).toBe('bk-past');

    const cancelled = await request(app.getHttpServer())
      .post('/me/bookings/bk-upcoming/cancel')
      .set('Authorization', `Bearer ${token}`);
    expect(cancelled.status).toBe(201);
    expect(cancelled.body.status).toBe('CANCELLED');

    const cancelledList = await request(app.getHttpServer())
      .get('/me/bookings?scope=cancelled')
      .set('Authorization', `Bearer ${token}`);
    expect(cancelledList.status).toBe(200);
    expect(cancelledList.body.bookings).toHaveLength(1);
  });
});
