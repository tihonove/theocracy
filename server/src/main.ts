// Точка входа: `node src/main.ts`. Настройки — переменные окружения (src/config.ts).
import { startServer } from './server.ts';

const running = await startServer(process.env);
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, () => {
    void running.stop().then(() => process.exit(0));
  });
}
