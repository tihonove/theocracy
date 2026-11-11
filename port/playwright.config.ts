import { defineConfig } from '@playwright/test';
export default defineConfig({
  testMatch: /.*\.spec\.ts/,
  use: { baseURL: 'http://localhost:5173', viewport: { width: 800, height: 600 } },
  webServer: { command: 'npx vite --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true },
});
