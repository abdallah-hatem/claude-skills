import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:4870' },
  expect: { timeout: 3000 },
  webServer: { command: 'npm run start', url: 'http://localhost:4870/kept', reuseExistingServer: false },
});
