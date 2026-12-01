import { defineConfig } from '@playwright/test';

const web = { command: 'pnpm exec next start', url: 'http://localhost:3000', reuseExistingServer: !process.env.CI };
const api = { command: 'pnpm --filter @start/api start', url: 'http://localhost:4000/health', reuseExistingServer: !process.env.CI };
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: 'http://localhost:3000',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: process.env.DEMO_PASSWORD ? [api, web] : web,
});
