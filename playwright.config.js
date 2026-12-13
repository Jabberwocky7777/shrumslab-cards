import { defineConfig } from '@playwright/test';

const port = 4179;

export default defineConfig({
  testDir: 'tests/render',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0, // a slow runner is not a bug; a test that passed on its second try is listed as flaky
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'en-US',
    timezoneId: 'UTC',
    ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}),
  },
  projects: [
    { name: 'tablet', use: { viewport: { width: 1024, height: 600 } } }, // a Fire 7
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'node tests/harness/server.mjs',
    url: `http://127.0.0.1:${port}/demo/tablet.html`,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
  },
});
