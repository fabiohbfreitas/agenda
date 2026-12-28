export interface SentryRuntimeInput {
  dsn?: string | undefined;
  environment?: string | undefined;
  release?: string | undefined;
}

export interface SentryRuntimeConfig {
  dsn: string | undefined;
  environment: string;
  release: string | undefined;
  enabled: boolean;
}

/**
 * Normalizes Sentry configuration across web and API.
 * When DSN is missing or blank, Sentry stays disabled so local runs,
 * tests, and CI never fail or emit noise.
 */
export function resolveSentryConfig(input: SentryRuntimeInput): SentryRuntimeConfig {
  const dsn = input.dsn?.trim() || undefined;
  const environment = input.environment?.trim() || 'development';
  const release = input.release?.trim() || undefined;

  return {
    dsn,
    environment,
    release,
    enabled: dsn !== undefined,
  };
}
