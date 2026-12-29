import 'reflect-metadata';

import type {
  BookingConfirmation,
  BookingScope,
  CreateBookingInput,
  HostBookingItem,
  ManagedBooking,
  RescheduleBookingInput,
} from '@agenda/contracts';
import { ConflictException, INestApplication } from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';

import { AppModule } from '../app.module.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

class InMemoryBookingsRepository implements BookingsRepository {
  private readonly taken = new Set<string>();
  private counter = 0;

  createWithLock(username: string, input: CreateBookingInput): Promise<BookingConfirmation> {
    const key = `${username}:${input.startUtc}`;
    if (this.taken.has(key)) {
      return Promise.reject(new ConflictException('This time slot is no longer available'));
    }

    this.taken.add(key);
    this.counter += 1;
    const start = new Date(input.startUtc);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    return Promise.resolve({
      id: `booking-${this.counter}`,
      startUtc: start.toISOString(),
      endUtc: end.toISOString(),
      guestName: input.guestName,
      guestEmail: input.guestEmail,
      status: 'CONFIRMED',
      manageToken: `token-${this.counter}`,
    });
  }

  findByManageToken(): Promise<ManagedBooking | null> {
    return Promise.resolve(null);
  }

  cancelByManageToken(): Promise<ManagedBooking> {
    return Promise.reject(new Error('Not implemented'));
  }

  rescheduleByManageToken(_token: string, _input: RescheduleBookingInput): Promise<ManagedBooking> {
    return Promise.reject(new Error('Not implemented'));
  }

  findByHostAndScope(_u: string, _s: BookingScope): Promise<HostBookingItem[]> {
    return Promise.resolve([]);
  }

  cancelByHost(): Promise<HostBookingItem> {
    return Promise.reject(new Error('Not implemented'));
  }
}

describe('POST /public/:username/bookings', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BOOKINGS_REPOSITORY)
      .useValue(new InMemoryBookingsRepository())
      .compile();

    app = moduleRef.createNestApplication(new NodeAdapter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows only one booking when two requests race for the same slot', async () => {
    const payload = {
      startUtc: '2026-12-30T12:00:00.000Z',
      guestName: 'Jane Doe',
      guestEmail: 'jane@example.com',
      notes: 'Intro call',
    };

    const [first, second] = await Promise.all([
      request(app.getHttpServer()).post('/public/demo/bookings').send(payload),
      request(app.getHttpServer()).post('/public/demo/bookings').send(payload),
    ]);

    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });

  it('rejects invalid booking payloads with 400', async () => {
    const res = await request(app.getHttpServer()).post('/public/demo/bookings').send({
      startUtc: 'not-a-date',
      guestName: '',
      guestEmail: 'invalid',
    });
    expect(res.status).toBe(400);
  });
});
