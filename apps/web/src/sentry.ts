import { resolveSentryConfig } from '@agenda/observability';
import * as Sentry from '@sentry/react';

export function initWebSentry(): boolean {
  const config = resolveSentryConfig({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.VITE_APP_ENV ?? import.meta.env.MODE,
    release: import.meta.env.VITE_APP_RELEASE,
  });

  if (!config.enabled || !config.dsn) {
    return false;
  }

  const apiBase = import.meta.env.VITE_API_URL ?? '/api';
  Sentry.init({
    dsn: config.dsn,
    environment: config.environment,
    ...(config.release ? { release: config.release } : {}),
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    tracePropagationTargets: [/^\/api/, apiBase],
    tracesSampleRate: config.environment === 'production' ? 0.2 : 1.0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
  });

  return true;
}
