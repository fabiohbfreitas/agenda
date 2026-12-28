import { describe, expect, it } from 'vite-plus/test';

import { resolveSentryConfig } from './index';

describe('resolveSentryConfig', () => {
  it('disables Sentry when DSN is missing or blank', () => {
    expect(resolveSentryConfig({})).toEqual({
      dsn: undefined,
      environment: 'development',
      release: undefined,
      enabled: false,
    });

    expect(resolveSentryConfig({ dsn: '   ' }).enabled).toBe(false);
  });

  it('enables Sentry and trims values when DSN is provided', () => {
    expect(
      resolveSentryConfig({
        dsn: ' https://examplePublicKey@o0.ingest.sentry.io/0 ',
        environment: 'production',
        release: 'abc123',
      }),
    ).toEqual({
      dsn: 'https://examplePublicKey@o0.ingest.sentry.io/0',
      environment: 'production',
      release: 'abc123',
      enabled: true,
    });
  });
});
