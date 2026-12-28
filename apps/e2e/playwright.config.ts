import { defineConfig, devices } from '@playwright/test';

const externalBaseUrl = process.env.BASE_URL?.trim();
const webUrl = externalBaseUrl || 'http://127.0.0.1:5173';
const apiUrl = 'http://127.0.0.1:3001';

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
            reuseExistingServer: !process.env.CI,
            timeout: 30_000,
          },
          {
            command: 'pnpm --filter @agenda/web preview --host 127.0.0.1',
            cwd: '../..',
            url: webUrl,
            reuseExistingServer: !process.env.CI,
            timeout: 30_000,
          },
        ],
      }),
});
