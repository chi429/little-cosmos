import { defineConfig } from '@playwright/test';
import { RELEASES } from './src/releases';

// Give each checkout its own port when several run tests at once: E2E_PORT=4300 npm run test:e2e
const PORT = Number(process.env.E2E_PORT ?? 4178);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 3,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome', // uses the installed Chrome, which has real GPU access
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] },
    screenshot: 'only-on-failure',
    // Nothing is news to the tests, or the note would open over every universe they come back to.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'little-cosmos:news', value: RELEASES[0]!.id }] }] },
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false, // whatever else is on this port may be a different build
    timeout: 90_000,
  },
});
