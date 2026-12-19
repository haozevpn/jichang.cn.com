import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4521',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        launchOptions: {
          args: ['--proxy-bypass-list=<-loopback>,127.0.0.1,localhost'],
        },
      },
    },
  ],
  webServer: {
    command: 'npx astro preview --host 127.0.0.1 --port 4521',
    port: 4521,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
