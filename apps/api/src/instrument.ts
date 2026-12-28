import { resolveSentryConfig } from '@agenda/observability';
import * as Sentry from '@sentry/nestjs';

export function initApiSentry(): boolean {
  const config = resolveSentryConfig({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    release: process.env.APP_RELEASE,
  });

  if (!config.enabled || !config.dsn) {
    return false;
  }

  Sentry.init({
    dsn: config.dsn,
    environment: config.environment,
    ...(config.release ? { release: config.release } : {}),
    tracesSampleRate: config.environment === 'production' ? 0.2 : 1.0,
  });

  return true;
}

initApiSentry();
