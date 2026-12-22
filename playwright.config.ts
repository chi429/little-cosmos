import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 3,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4178',
    channel: 'chrome', // uses the installed Chrome, which has real GPU access
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4178 --strictPort',
    url: 'http://localhost:4178',
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
  },
});
