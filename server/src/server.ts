// Запуск сервиса: настройки из окружения, база, HTTP, корректное завершение.
import type { AddressInfo } from 'node:net';
import { createApp, type App, type AppDeps } from './app.ts';
import { loadConfig, type Config } from './config.ts';
import { Store } from './store.ts';

export interface Running {
  app: App;
  store: Store;
  config: Config;
  /** Фактический порт (при PORT=0 — выбранный системой). */
  port: number;
  /** Закрыть сервер (дождаться текущих запросов не дольше graceMs) и базу. */
  stop: (graceMs?: number) => Promise<void>;
}

export async function startServer(
  env: Record<string, string | undefined>,
  extra: Partial<Pick<AppDeps, 'now' | 'jwksFetcher' | 'log'>> = {},
): Promise<Running> {
  const config = loadConfig(env);
  const store = new Store(config.dbPath);
  const app = createApp({ config, store, ...extra });
  const log = extra.log ?? ((line: string) => process.stdout.write(`${line}\n`));
  try {
    await new Promise<void>((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(config.port, config.host, () => {
        app.server.off('error', reject);
        resolve();
      });
    });
  } catch (e) {
    store.close();
    throw e;
  }
  const port = (app.server.address() as AddressInfo).port;
  log(`${new Date().toISOString()} listening on ${config.host}:${port}, db ${config.dbPath === ':memory:' ? 'in memory' : 'file'}`);
  let stopping: Promise<void> | null = null;
  const stop = (graceMs = 10_000): Promise<void> => {
    stopping ??= (async () => {
      const t = setTimeout(() => app.server.closeAllConnections(), graceMs);
      await app.close();
      clearTimeout(t);
      store.close();
      log(`${new Date().toISOString()} stopped`);
    })();
    return stopping;
  };
  return { app, store, config, port, stop };
}
