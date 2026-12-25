// ВРЕМЕННЫЙ (этап 102, не коммитить): точечные спеки проекта dev общего конфига на своём порту
import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT ?? 5550);
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /[\\/]tests[\\/]e2e[\\/][^\\/]+\.spec\.ts$/,
  timeout: 300_000, workers: 1,
  use: { viewport: { width: 1000, height: 800 }, baseURL: `http://localhost:${port}` },
  webServer: [{ command: `npx vite --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false, env: { VITE_PLAY_MODE: 'classic' } }],
});
