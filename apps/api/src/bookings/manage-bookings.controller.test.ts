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
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';

import { AppModule } from '../app.module.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

class InMemoryManageBookingsRepository implements BookingsRepository {
  private readonly store = new Map<string, ManagedBooking>();

  constructor() {
    this.store.set('valid-token', {
      id: 'bk-1',
      startUtc: '2026-12-30T12:00:00.000Z',
      endUtc: '2026-12-30T12:30:00.000Z',
      guestName: 'Jane Doe',
      guestEmail: 'jane@example.com',
      notes: 'Intro call',
      status: 'CONFIRMED',
      manageToken: 'valid-token',
      host: {
        username: 'demo',
        name: 'Demo Professional',
        timezone: 'America/Sao_Paulo',
        slotDurationMin: 30,
      },
    });
  }

  createWithLock(_u: string, _i: CreateBookingInput): Promise<BookingConfirmation> {
    return Promise.reject(new Error('Not implemented'));
  }

  findByManageToken(token: string): Promise<ManagedBooking | null> {
    return Promise.resolve(this.store.get(token) ?? null);
  }

  cancelByManageToken(token: string): Promise<ManagedBooking> {
    const existing = this.store.get(token);
    if (!existing) return Promise.reject(new NotFoundException('Booking not found'));
    if (existing.status === 'CANCELLED') {
      return Promise.reject(new ConflictException('Booking is already cancelled'));
    }
    const updated: ManagedBooking = { ...existing, status: 'CANCELLED' };
    this.store.set(token, updated);
    return Promise.resolve(updated);
  }

  rescheduleByManageToken(token: string, input: RescheduleBookingInput): Promise<ManagedBooking> {
    const existing = this.store.get(token);
    if (!existing) return Promise.reject(new NotFoundException('Booking not found'));
    if (existing.status === 'CANCELLED') {
      return Promise.reject(new ConflictException('Cancelled bookings cannot be rescheduled'));
    }
    const start = new Date(input.startUtc);
    const updated: ManagedBooking = {
      ...existing,
      startUtc: start.toISOString(),
      endUtc: new Date(start.getTime() + 30 * 60 * 1000).toISOString(),
    };
    this.store.set(token, updated);
    return Promise.resolve(updated);
  }

  findByHostAndScope(_u: string, _s: BookingScope): Promise<HostBookingItem[]> {
    return Promise.resolve([]);
  }

  cancelByHost(): Promise<HostBookingItem> {
    return Promise.reject(new Error('Not implemented'));
  }
}

describe('/bookings/manage/:token', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BOOKINGS_REPOSITORY)
      .useValue(new InMemoryManageBookingsRepository())
      .compile();

    app = moduleRef.createNestApplication(new NodeAdapter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('fetches, reschedules, cancels and rejects double-cancel', async () => {
    const missing = await request(app.getHttpServer()).get('/bookings/manage/nope');
    expect(missing.status).toBe(404);

    const fetched = await request(app.getHttpServer()).get('/bookings/manage/valid-token');
    expect(fetched.status).toBe(200);
    expect(fetched.body.status).toBe('CONFIRMED');

    const rescheduled = await request(app.getHttpServer())
      .post('/bookings/manage/valid-token/reschedule')
      .send({ startUtc: '2026-12-30T14:00:00.000Z' });
    expect(rescheduled.status).toBe(201);
    expect(rescheduled.body.startUtc).toBe('2026-12-30T14:00:00.000Z');

    const cancelled = await request(app.getHttpServer()).post(
      '/bookings/manage/valid-token/cancel',
    );
    expect(cancelled.status).toBe(201);
    expect(cancelled.body.status).toBe('CANCELLED');

    const doubleCancel = await request(app.getHttpServer()).post(
      '/bookings/manage/valid-token/cancel',
    );
    expect(doubleCancel.status).toBe(409);

    const rescheduleCancelled = await request(app.getHttpServer())
      .post('/bookings/manage/valid-token/reschedule')
      .send({ startUtc: '2026-12-30T15:00:00.000Z' });
    expect(rescheduleCancelled.status).toBe(409);
  });
});
