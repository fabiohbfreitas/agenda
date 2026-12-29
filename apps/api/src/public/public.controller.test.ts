import 'reflect-metadata';

import { INestApplication } from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';

import { AppModule } from '../app.module.js';
import {
  PUBLIC_REPOSITORY,
  type PublicHostRecord,
  type PublicRepository,
} from './public.repository.js';

const mockHost: PublicHostRecord = {
  id: 'host-1',
  username: 'demo',
  name: 'Demo Professional',
  timezone: 'America/Sao_Paulo',
  slotDurationMin: 30,
  bufferMin: 0,
  minNoticeHours: 0,
  maxDaysAhead: 60,
  blockBrazilianHolidays: false,
  availabilityRules: [
    { weekday: 0, startTime: '09:00', endTime: '11:00' },
    { weekday: 1, startTime: '09:00', endTime: '11:00' },
    { weekday: 2, startTime: '09:00', endTime: '11:00' },
    { weekday: 3, startTime: '09:00', endTime: '11:00' },
    { weekday: 4, startTime: '09:00', endTime: '11:00' },
    { weekday: 5, startTime: '09:00', endTime: '11:00' },
    { weekday: 6, startTime: '09:00', endTime: '11:00' },
  ],
  overrides: [],
  busyIntervals: [],
};

describe('Public endpoints', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const repo: PublicRepository = {
      findHostByUsername(username: string) {
        return Promise.resolve(username === mockHost.username ? mockHost : null);
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PUBLIC_REPOSITORY)
      .useValue(repo)
      .compile();

    app = moduleRef.createNestApplication(new NodeAdapter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns public profile without email and 404 for unknown users', async () => {
    const res = await request(app.getHttpServer()).get('/public/demo');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      username: 'demo',
      name: 'Demo Professional',
      timezone: 'America/Sao_Paulo',
      slotDurationMin: 30,
    });
    expect(res.body).not.toHaveProperty('email');

    const notFound = await request(app.getHttpServer()).get('/public/nobody');
    expect(notFound.status).toBe(404);
  });

  it('returns UTC slots for a valid date range and 400 for invalid query', async () => {
    const tomorrowDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    const res = await request(app.getHttpServer()).get(
      `/public/demo/slots?from=${tomorrow}&to=${tomorrow}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.slots).toHaveLength(4);
    expect(res.body.slots[0].startUtc).toMatch(/Z$/);

    const bad = await request(app.getHttpServer()).get('/public/demo/slots?from=bad&to=bad');
    expect(bad.status).toBe(400);
  });
});
