import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  testMatch: '**/*.spec.js',
  timeout: 45_000,
  workers: 1,
  reporter: 'list',
  use: {
    channel: process.env.NEXUS_E2E_CHANNEL || 'chrome',
    timezoneId: 'Asia/Baku',
    viewport: { width: 1440, height: 1000 },
  },
});
