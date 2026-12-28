import {
  type ArgumentsHost,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vite-plus/test';

import { ProblemDetailsFilter } from './problem-details.filter.js';

function createMockHost(url: string) {
  let capturedStatus = 0;
  let capturedBody: unknown;
  const headers: Record<string, string> = {};

  const response = {
    status(code: number) {
      capturedStatus = code;
      return response;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return response;
    },
    json(body: unknown) {
      capturedBody = body;
      return response;
    },
  };

  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ originalUrl: url, url }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;

  return {
    host,
    getStatus: () => capturedStatus,
    getBody: () => capturedBody,
    getHeader: (name: string) => headers[name.toLowerCase()],
  };
}

describe('ProblemDetailsFilter', () => {
  const filter = new ProblemDetailsFilter();

  it('formats validation BadRequestException with issues array', () => {
    const mock = createMockHost('/public/demo/bookings');
    filter.catch(
      new BadRequestException({
        message: 'Invalid booking payload',
        issues: [{ path: ['guestEmail'], message: 'Enter a valid email address', code: 'invalid' }],
      }),
      mock.host,
    );

    expect(mock.getStatus()).toBe(400);
    expect(mock.getHeader('content-type')).toContain('application/problem+json');
    expect(mock.getBody()).toEqual({
      type: 'urn:agenda:error:bad-request',
      title: 'Bad Request',
      status: 400,
      detail: 'Invalid booking payload',
      instance: '/public/demo/bookings',
      issues: [{ path: ['guestEmail'], message: 'Enter a valid email address', code: 'invalid' }],
    });
  });

  it('formats NotFoundException and ConflictException with semantic URNs', () => {
    const notFound = createMockHost('/public/unknown');
    filter.catch(new NotFoundException('User not found'), notFound.host);
    expect(notFound.getStatus()).toBe(404);
    expect(notFound.getBody()).toMatchObject({
      type: 'urn:agenda:error:not-found',
      title: 'Not Found',
      status: 404,
      detail: 'User not found',
      instance: '/public/unknown',
    });

    const conflict = createMockHost('/public/demo/bookings');
    filter.catch(new ConflictException('Slot taken'), conflict.host);
    expect(conflict.getStatus()).toBe(409);
    expect(conflict.getBody()).toMatchObject({
      type: 'urn:agenda:error:conflict',
      title: 'Conflict',
      status: 409,
      detail: 'Slot taken',
    });
  });

  it('masks unexpected errors as 500 Internal Server Error', () => {
    const mock = createMockHost('/me');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    filter.catch(new Error('sensitive db password leak'), mock.host);
    spy.mockRestore();

    expect(mock.getStatus()).toBe(500);
    expect(mock.getHeader('content-type')).toContain('application/problem+json');
    expect(mock.getBody()).toEqual({
      type: 'urn:agenda:error:internal-server-error',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: '/me',
    });
  });
});
