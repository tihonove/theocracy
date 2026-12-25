// Место в хранилище браузера (этап 59): «постоянное хранилище» (navigator.storage.persist), занято/квота (estimate),
// нехватка места — QuotaError с понятным текстом «нужно … есть …». Шов StorageProbe: браузер (navigator.storage) и
// подделка в тестах. Чистый код: navigator берётся из globalThis, нет его — «не знаю» (null), а не ошибка.

export interface StorageEstimateLite { usage: number; quota: number }

export interface StorageProbe {
  /** Занято и квота источника страницы; браузер не говорит — null. */
  estimate(): Promise<StorageEstimateLite | null>;
  /** Попросить постоянное хранилище; true — дали, false — нет, null — браузер не умеет. */
  persist(): Promise<boolean | null>;
  /** Уже постоянное? null — не умеет. */
  persisted(): Promise<boolean | null>;
}

interface NavStorage {
  estimate?(): Promise<{ usage?: number; quota?: number }>;
  persist?(): Promise<boolean>;
  persisted?(): Promise<boolean>;
}

/** navigator.storage страницы (нет — всё null). */
export function browserStorage(nav: { storage?: NavStorage } | undefined = (globalThis as { navigator?: { storage?: NavStorage } }).navigator): StorageProbe {
  const s = nav?.storage;
  const safe = async <T>(f: (() => Promise<T>) | undefined): Promise<T | null> => { try { return f ? await f() : null; } catch { return null; } };
  return {
    async estimate() {
      const e = await safe(s?.estimate?.bind(s));
      return e && typeof e.quota === 'number' ? { usage: e.usage ?? 0, quota: e.quota } : null;
    },
    persist: () => safe(s?.persist?.bind(s)),
    persisted: () => safe(s?.persisted?.bind(s)),
  };
}

const KB = 1024;
/** «12,3 МБ» — для строк страницы. */
export function formatBytes(n: number): string {
  if (n < KB) return `${n} Б`;
  const units = ['КБ', 'МБ', 'ГБ', 'ТБ'];
  let v = n / KB, i = 0;
  while (v >= KB && i < units.length - 1) { v /= KB; i++; }
  return `${v.toFixed(v < 10 ? 1 : 0).replace('.', ',')} ${units[i]}`;
}

/** Не хватает места: сколько нужно и сколько есть (байты; есть — null, если браузер не сказал). */
export class QuotaError extends Error {
  readonly need: number;
  readonly available: number | null;
  /** atLeast — размеры не всех файлов известны: «нужно не меньше». */
  constructor(what: string, need: number, available: number | null, atLeast = false) {
    super(`Не хватает места в хранилище браузера для ${what}: нужно ${atLeast ? 'не меньше ' : ''}${formatBytes(need)}` +
      (available === null ? '' : `, свободно ${formatBytes(Math.max(0, available))}`) +
      '. Освободите место (удалите другие наборы или данные сайтов) или разрешите сайту хранить больше.');
    this.name = 'QuotaError';
    this.need = need;
    this.available = available;
  }
}

/** Ошибка записи — нехватка квоты (IndexedDB: DOMException QuotaExceededError, у старых браузеров — code 22). */
export function isQuotaError(e: unknown): boolean {
  if (e instanceof QuotaError) return true;
  const x = e as { name?: string; code?: number } | null;
  return !!x && (x.name === 'QuotaExceededError' || x.code === 22); // число: DOMException.QUOTA_EXCEEDED_ERR
}

/** Свободно по estimate() (квота − занято); браузер не сказал — null. */
export async function freeSpace(p: StorageProbe | undefined): Promise<number | null> {
  const e = p ? await p.estimate() : null;
  return e ? e.quota - e.usage : null;
}

/** Проверка заранее: нужно `need` байт, свободно меньше — QuotaError. Не знаем свободного — молча пропускаем. */
/** Замечание 64: запас места под сохранения игрока (10 слотов до ~3 МБ, их резервы облака, настройки — с большим запасом). Фоновые
 *  записи, без которых игра идёт (перекодированные ролики), его не занимают: сохранение важнее ролика. */
export const SAVES_RESERVE_BYTES = 64 * 1024 * 1024; // число: байт (64 МБ)

export async function ensureSpace(p: StorageProbe | undefined, what: string, need: number): Promise<void> {
  const free = await freeSpace(p);
  if (free !== null && need > free) throw new QuotaError(what, need, free);
}

/** Строка страницы: «хранилище: занято 412 МБ из 1,2 ГБ; постоянное — да». */
export function storageLine(e: StorageEstimateLite | null, persisted: boolean | null): string {
  const used = e ? `занято ${formatBytes(e.usage)} из ${formatBytes(e.quota)}` : 'сколько занято — браузер не сообщает';
  const pers = persisted === null ? 'постоянное хранилище браузер не поддерживает'
    : persisted ? 'постоянное (браузер не сотрёт сам)' : 'не постоянное (браузер может стереть при нехватке места)';
  return `хранилище: ${used}; ${pers}`;
}
