// Этап 67: настройки облачных сохранений — один файл. Адрес сервера (этап 65, stages/65-cloud-server/out/api.md §1) и Google
// Client ID (там же §2, не секрет); в сборке сайта — боевые, локально — переменные сборки VITE_CLOUD_API / VITE_GOOGLE_CLIENT_ID
// (e2e: сервер облака на localhost:5192). Числа клиента (повторы, таймаут) — здесь же. Чистый код: браузер и node.

export interface CloudConfig {
  /** Базовый адрес API без завершающей «/» (методы — под /v1, api.md §1). */
  api: string;
  /** Google OAuth Client ID для Google Identity Services. */
  clientId: string;
  /** Скрипт Google Identity Services: грузится только по нажатию «Войти через Google». */
  gisUrl: string;
  /** Повтор после сбоя (сеть, 5xx, 507, 429): первая задержка, множитель, предел, мс. 429 — не раньше Retry-After. */
  retryFirstMs: number;
  retryFactor: number;
  retryMaxMs: number;
  /** Предел одного запроса, мс (сервер держит весь запрос до 120 с — api.md §6; клиенту столько ждать незачем). */
  requestTimeoutMs: number;
  /** Сверка при открытии окна Load — не чаще, чем раз в столько мс (после сохранения и при входе — всегда). */
  loadSyncMinMs: number;
  /** Предел слота после распаковки gzip из облака, байт (защита от «бомбы»; сохранения человека — до 2,7 МБ). */
  maxUnpackedBytes: number;
  /** Предел слота сервера (сжатого тела), байт, — если сервер не прислал limits в списке (api.md §6: 2 МБ). Нужен только чтобы
   *  понять обрыв соединения при отправке большего тела: сервер отвечает 413 до чтения тела и закрывает соединение (этап 74). */
  maxSlotBytes: number;
}

/** Боевой сервер этапа 65 и Client ID из api.md §2. */
export const CLOUD_DEFAULTS: CloudConfig = {
  api: 'https://theocracy.tihonove.dev',
  clientId: '936100227183-g33j548j8s2ler5pv3m0fcarfuch5hmm.apps.googleusercontent.com',
  gisUrl: 'https://accounts.google.com/gsi/client',
  retryFirstMs: 5_000,
  retryFactor: 2,
  retryMaxMs: 5 * 60_000,
  requestTimeoutMs: 30_000,
  loadSyncMinMs: 15_000,
  maxUnpackedBytes: 64 * 1024 * 1024,
  maxSlotBytes: 2 * 1024 * 1024,
};

/** Настройки из переменных сборки (import.meta.env): VITE_CLOUD_API, VITE_GOOGLE_CLIENT_ID; пусто — боевые. */
export function cloudConfig(env: Record<string, string | undefined> = {}): CloudConfig {
  const pick = (v: string | undefined, def: string) => (v && v.trim() ? v.trim() : def);
  return { ...CLOUD_DEFAULTS, api: pick(env.VITE_CLOUD_API, CLOUD_DEFAULTS.api).replace(/\/+$/, ''), clientId: pick(env.VITE_GOOGLE_CLIENT_ID, CLOUD_DEFAULTS.clientId) };
}

/** Ключи localStorage облака: вход (токен сервера и свой id пользователя) и состояние синхронизации слотов. */
export const CLOUD_KEYS = { session: 'theocracy.cloud.session', sync: 'theocracy.cloud.sync' } as const;
