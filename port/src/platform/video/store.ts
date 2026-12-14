// Этап 61: хранилище роликов — шов VideoStore. Для каждого ролика запись (состояние, откуда, размеры, сверка) и до двух
// Blob: исходник `.mpg` (временно, до перекодирования) и готовый WebM. Реализации: память (тесты, здесь) и IndexedDB
// (./idb.ts, база theocracy-video). Чистый код.
//   source — исходник скопирован, ждёт перекодирования; ready — WebM готов, исходник удалён; error — перекодировать не
//   удалось (исходник удалён, ролик пропускается; повторный импорт попробует снова).

export type ClipState = 'source' | 'ready' | 'error';

export interface ClipRecord {
  readonly name: string;
  state: ClipState;
  /** Откуда исходник: цепочка источника («mdf+mds (…) → iso9660 (…)», «папка», «сервер»). */
  origin: string;
  /** Исходник: байт и sha256; сверка с манифестом. */
  sourceBytes: number;
  sourceSha: string;
  match: 'same' | 'other';
  /** Готовый WebM. */
  webmBytes?: number;
  durationMs?: number;
  width?: number;
  height?: number;
  codec?: string;
  /** Сколько длилось перекодирование, мс. */
  transcodeMs?: number;
  error?: string;
  /** ISO-время последнего изменения. */
  date: string;
}

export interface VideoStore {
  readonly kind: string;
  list(): Promise<ClipRecord[]>;
  get(name: string): Promise<ClipRecord | undefined>;
  /** Положить исходник (запись — state 'source'); прежние WebM и исходник этого ролика заменяются. */
  putSource(rec: ClipRecord, source: Blob): Promise<void>;
  source(name: string): Promise<Blob | undefined>;
  /**
   * WebM готов: записать его, запись → ready, исходник удалить — одним действием, и только если запись всё ещё про тот же
   * исходник (sourceSha) и в состоянии source; иначе (ролик забыт или заменён новым импортом) — ничего, false.
   */
  putReady(name: string, sourceSha: string, webm: Blob, info: Partial<ClipRecord>): Promise<boolean>;
  /** Ошибка перекодирования: запись → error, исходник удалить (с той же проверкой sourceSha). */
  setError(name: string, sourceSha: string, message: string): Promise<boolean>;
  ready(name: string): Promise<Blob | undefined>;
  clear(): Promise<void>;
}

const now = () => new Date().toISOString();

/** Проверка «запись всё ещё про этот исходник» и новая запись (общая для реализаций). */
export function settle(cur: ClipRecord | undefined, sourceSha: string, patch: Partial<ClipRecord>): ClipRecord | undefined {
  if (!cur || cur.state !== 'source' || cur.sourceSha !== sourceSha) return undefined;
  return { ...cur, ...patch, name: cur.name, date: now() };
}

export function memoryVideoStore(): VideoStore {
  const recs = new Map<string, ClipRecord>(), src = new Map<string, Blob>(), webm = new Map<string, Blob>();
  return {
    kind: 'память',
    list: async () => [...recs.values()].map(r => ({ ...r })),
    get: async n => { const r = recs.get(n); return r && { ...r }; },
    async putSource(rec, b) { recs.set(rec.name, { ...rec, state: 'source' }); src.set(rec.name, b); webm.delete(rec.name); },
    source: async n => src.get(n),
    async putReady(n, sha, b, info) {
      const r = settle(recs.get(n), sha, { ...info, state: 'ready', webmBytes: b.size, error: undefined });
      if (!r) return false;
      recs.set(n, r); webm.set(n, b); src.delete(n);
      return true;
    },
    async setError(n, sha, message) {
      const r = settle(recs.get(n), sha, { state: 'error', error: message });
      if (!r) return false;
      recs.set(n, r); src.delete(n);
      return true;
    },
    ready: async n => recs.get(n)?.state === 'ready' ? webm.get(n) : undefined,
    async clear() { recs.clear(); src.clear(); webm.clear(); },
  };
}

/** Байт в хранилище по записям: исходники ждущих + WebM готовых. */
export function storedBytes(rs: readonly ClipRecord[]): number {
  return rs.reduce((a, r) => a + (r.state === 'source' ? r.sourceBytes : r.state === 'ready' ? r.webmBytes ?? 0 : 0), 0);
}
