import { defineConfig, devices } from '@playwright/test';

const externalBaseUrl = process.env.BASE_URL?.trim();
const webPort = process.env.WEB_PORT ?? '5173';
const apiPort = process.env.PORT ?? '3001';
const webUrl = externalBaseUrl || `http://127.0.0.1:${webPort}`;
const apiUrl = `http://127.0.0.1:${apiPort}`;
const reuseServers = !process.env.CI && !process.env.WEB_PORT;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: '../../artifacts/playwright-report', open: 'never' }],
  ],
  outputDir: '../../artifacts/test-results',
  use: {
    baseURL: webUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  ...(externalBaseUrl
    ? {}
    : {
        webServer: [
          {
            command: 'pnpm --filter @agenda/api start',
            cwd: '../..',
            url: `${apiUrl}/health`,
            reuseExistingServer: reuseServers,
            timeout: 30_000,
            env: {
              PORT: apiPort,
              WEB_ORIGIN: webUrl,
              DATABASE_URL:
                process.env.DATABASE_URL ??
                'postgresql://agenda:agenda_dev_password@localhost:5432/agenda?schema=public',
              KEYCLOAK_ISSUER: process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/agenda',
              KEYCLOAK_CLIENT_ID: process.env.KEYCLOAK_CLIENT_ID ?? 'agenda-web',
              SMTP_HOST: process.env.SMTP_HOST ?? '127.0.0.1',
              SMTP_PORT: process.env.SMTP_PORT ?? '1025',
              SMTP_FROM: process.env.SMTP_FROM ?? 'Agenda <noreply@agenda.local>',
            },
          },
          {
            command: `pnpm --filter @agenda/web preview --host 127.0.0.1 --port ${webPort} --strictPort`,
            cwd: '../..',
            url: webUrl,
            reuseExistingServer: reuseServers,
            timeout: 30_000,
            env: {
              API_PROXY_TARGET: apiUrl,
            },
          },
        ],
      }),
});
