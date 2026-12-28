import { describe, expect, it } from 'vite-plus/test';

import { toApiError } from './api-error';

describe('toApiError', () => {
  it('extracts detail and type from application/problem+json responses', async () => {
    const response = new Response(
      JSON.stringify({
        type: 'urn:agenda:error:conflict',
        title: 'Conflict',
        status: 409,
        detail: 'This time slot is no longer available',
        instance: '/public/demo/bookings',
      }),
      {
        status: 409,
        headers: { 'content-type': 'application/problem+json; charset=utf-8' },
      },
    );

    const error = await toApiError(response, 'Fallback error');
    expect(error.message).toBe('This time slot is no longer available');
    expect(error.status).toBe(409);
    expect(error.type).toBe('urn:agenda:error:conflict');
  });

  it('uses fallback message when response body is not Problem Details', async () => {
    const response = new Response('Bad Gateway', {
      status: 502,
      headers: { 'content-type': 'text/plain' },
    });

    const error = await toApiError(response, 'Could not save');
    expect(error.message).toBe('Could not save');
    expect(error.status).toBe(502);
  });
});
