// Настройки сервиса: переменные окружения со значениями по умолчанию.
// Все числа лимитов — здесь и только здесь.

/** Ведро частоты: ёмкость (всплеск) и пополнение в минуту. */
export interface RateRule {
  burst: number;
  perMinute: number;
}

export interface Config {
  port: number;
  host: string;
  /** Путь к файлу SQLite; `:memory:` — база в памяти (тесты). */
  dbPath: string;
  googleClientId: string;
  googleJwksUrl: string;
  /** Разрешённые Origin; запись `scheme://host:*` — любой порт (и без порта). */
  corsOrigins: string[];
  /** Сколько доверенных прокси перед сервисом (0 — адрес сокета). */
  trustedProxyHops: number;
  /** Диапазоны узлов Cloudflare: от них берём адрес игрока из CF-Connecting-IP (clientip.ts). Пусто — не верим никому. */
  cloudflareRanges: string[];
  /** Общий потолок суммы размеров всех сохранений, байт. */
  maxTotalBytes: number;
  limits: Limits;
}

export interface Limits {
  /** Число слотов — как в игре (`SAVE_SLOTS = 10`, port/src/view/saveload/saveload.ts). */
  slotCount: number;
  /** Предел одного сохранения, байт. */
  maxSlotBytes: number;
  /** Предел тела JSON-запроса, байт. */
  maxJsonBytes: number;
  /** Предел длины ID-токена Google, символов. */
  maxCredentialChars: number;
  /** Предел метки после раскодирования, байт UTF-8. */
  maxLabelBytes: number;
  /** Предел сырого (percent-encoded) заголовка метки, символов. */
  maxLabelHeaderChars: number;
  /** Срок жизни токена сервера (скользящий), мс. */
  tokenTtlMs: number;
  /** Не продлевать срок токена чаще, чем раз в столько мс (снижает записи в базу). */
  tokenTouchIntervalMs: number;
  /** Сколько живых токенов на аккаунт; лишние (самые давно использованные) вытесняются. */
  maxSessionsPerAccount: number;
  /** Допуск часов при проверке exp/iat/nbf токена Google, с. */
  clockSkewSec: number;
  /** JWKS: срок кэша, если Google не прислал max-age, с. */
  jwksDefaultMaxAgeSec: number;
  /** JWKS: не перезапрашивать ключи из-за неизвестного kid чаще, чем раз в столько с. */
  jwksRefetchCooldownSec: number;
  /** JWKS: таймаут запроса ключей, мс. */
  jwksFetchTimeoutMs: number;
  /** Частота: все запросы /v1 с одного IP. */
  rateIp: RateRule;
  /** Частота: вход (POST /v1/auth/google) с одного IP — строже. */
  rateLogin: RateRule;
  /** Частота: запросы одного аккаунта (по любому его токену). */
  rateAccount: RateRule;
  /** Предел числа записей в каждом счётчике частоты (память). */
  rateMaxEntries: number;
  /** Таймауты HTTP-сервера, мс. */
  headersTimeoutMs: number;
  requestTimeoutMs: number;
  keepAliveTimeoutMs: number;
  /** Как часто чистить просроченные токены и счётчики, мс. */
  sweepIntervalMs: number;
}

export const DEFAULT_GOOGLE_CLIENT_ID =
  '936100227183-g33j548j8s2ler5pv3m0fcarfuch5hmm.apps.googleusercontent.com';
export const DEFAULT_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const DEFAULT_CORS_ORIGINS = 'https://tihonove.github.io,http://localhost:*,http://127.0.0.1:*';

/** https://www.cloudflare.com/ips-v4 и /ips-v6, прочитано 2026-12-27. Меняются редко; новый узел вне списка — предел по узлу, не отказ. */
export const DEFAULT_CLOUDFLARE_RANGES =
  '173.245.48.0/20,103.21.244.0/22,103.22.200.0/22,103.31.4.0/22,141.101.64.0/18,108.162.192.0/18,190.93.240.0/20,' +
  '188.114.96.0/20,197.234.240.0/22,198.41.128.0/17,162.158.0.0/15,104.16.0.0/13,104.24.0.0/14,172.64.0.0/13,131.0.72.0/22,' +
  '2400:cb00::/32,2606:4700::/32,2803:f800::/32,2405:b500::/32,2405:8100::/32,2a06:98c0::/29,2c0f:f248::/32';

const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_LIMITS: Limits = {
  slotCount: 10,
  maxSlotBytes: 2 * 1024 * 1024,
  maxJsonBytes: 8 * 1024,
  maxCredentialChars: 4096,
  maxLabelBytes: 256,
  maxLabelHeaderChars: 1024,
  tokenTtlMs: 365 * DAY_MS,
  tokenTouchIntervalMs: 60 * 1000,
  maxSessionsPerAccount: 20,
  clockSkewSec: 60,
  jwksDefaultMaxAgeSec: 3600,
  jwksRefetchCooldownSec: 60,
  jwksFetchTimeoutMs: 5000,
  rateIp: { burst: 120, perMinute: 120 },
  rateLogin: { burst: 10, perMinute: 5 },
  rateAccount: { burst: 60, perMinute: 60 },
  rateMaxEntries: 100_000,
  headersTimeoutMs: 15_000,
  requestTimeoutMs: 120_000,
  keepAliveTimeoutMs: 5_000,
  sweepIntervalMs: 10 * 60 * 1000,
};

type Env = Record<string, string | undefined>;

function int(env: Env, name: string, def: number, min: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') return def;
  if (!/^\d+$/.test(raw.trim())) throw new Error(`${name}: ожидалось целое число, получено «${raw}»`);
  const n = Number(raw.trim());
  if (!Number.isSafeInteger(n) || n < min) throw new Error(`${name}: должно быть целым ≥ ${min}`);
  return n;
}

function str(env: Env, name: string, def: string): string {
  const raw = env[name];
  return raw === undefined || raw.trim() === '' ? def : raw.trim();
}

function rate(env: Env, prefix: string, def: RateRule): RateRule {
  return {
    burst: int(env, `${prefix}_BURST`, def.burst, 1),
    perMinute: int(env, `${prefix}_PER_MIN`, def.perMinute, 1),
  };
}

/** Читает настройки из окружения. Неверное значение — исключение при старте. */
export function loadConfig(env: Env): Config {
  const list = (raw: string): string[] => raw.split(',').map((s) => s.trim()).filter((s) => s !== '');
  const corsOrigins = list(str(env, 'CORS_ORIGINS', DEFAULT_CORS_ORIGINS));
  const ranges = str(env, 'CLOUDFLARE_RANGES', DEFAULT_CLOUDFLARE_RANGES);
  return {
    port: int(env, 'PORT', 8080, 0),
    host: str(env, 'HOST', '0.0.0.0'),
    dbPath: str(env, 'DB_PATH', './data/theocracy.db'),
    googleClientId: str(env, 'GOOGLE_CLIENT_ID', DEFAULT_GOOGLE_CLIENT_ID),
    googleJwksUrl: str(env, 'GOOGLE_JWKS_URL', DEFAULT_JWKS_URL),
    corsOrigins,
    trustedProxyHops: int(env, 'TRUSTED_PROXY_HOPS', 0, 0),
    cloudflareRanges: ranges === 'none' ? [] : list(ranges),
    maxTotalBytes: int(env, 'MAX_TOTAL_BYTES', 4 * 1024 * 1024 * 1024, 1),
    limits: {
      ...DEFAULT_LIMITS,
      rateIp: rate(env, 'RATE_IP', DEFAULT_LIMITS.rateIp),
      rateLogin: rate(env, 'RATE_LOGIN', DEFAULT_LIMITS.rateLogin),
      rateAccount: rate(env, 'RATE_ACCOUNT', DEFAULT_LIMITS.rateAccount),
    },
  };
}
