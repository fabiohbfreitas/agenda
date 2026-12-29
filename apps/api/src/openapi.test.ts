import 'reflect-metadata';

import { INestApplication } from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';

import { AppModule } from './app.module.js';
import { ProblemDetailsFilter } from './common/problem-details.filter.js';
import { setupOpenApi } from './openapi.js';

describe('OpenAPI + Scalar & Problem Details', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication(new NodeAdapter());
    app.useGlobalFilters(new ProblemDetailsFilter());
    setupOpenApi(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves /openapi.json with ProblemDetails and Zod schemas', async () => {
    const res = await request(app.getHttpServer()).get('/openapi.json');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');

    const spec = res.body as {
      openapi: string;
      info: { title: string };
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    };

    expect(spec.openapi).toBeDefined();
    expect(spec.info.title).toBe('Agenda API');
    expect(spec.paths['/health']).toBeDefined();
    expect(spec.paths['/me']).toBeDefined();
    expect(spec.paths['/public/{username}/bookings']).toBeDefined();
    expect(spec.components.schemas.ProblemDetails).toBeDefined();
    expect(spec.components.schemas.CreateBookingInput).toBeDefined();
    expect(spec.components.schemas.SetAvailabilityInput).toBeDefined();
  });

  it('serves Scalar API reference HTML at /docs', async () => {
    const res = await request(app.getHttpServer()).get('/docs');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('/openapi.json');
  });

  it('returns application/problem+json for invalid booking payloads', async () => {
    const res = await request(app.getHttpServer()).post('/public/demo/bookings').send({
      startUtc: 'invalid',
      guestName: '',
      guestEmail: 'not-an-email',
    });

    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({
      type: 'urn:agenda:error:bad-request',
      title: 'Bad Request',
      status: 400,
      detail: 'Invalid booking payload',
      instance: '/public/demo/bookings',
    });
    expect(Array.isArray((res.body as { issues?: unknown[] }).issues)).toBe(true);
  });
});
