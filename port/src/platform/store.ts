// Локальное хранилище загруженных файлов игры: интерфейс + память (тесты). IndexedDB (браузер) — idb.ts.
// Хранит байты по пути (вид манифеста) и одну запись «мета» (что за манифест, статус файлов, согласие продолжить).

export interface StoreMeta {
  /** sha256 манифеста, с которым сверяли; другой манифест — файлы считаются не загруженными. */
  manifestId: string;
  /** Путь → результат сверки: ok — sha256 совпал, bad — отличается. */
  status: Record<string, 'ok' | 'bad'>;
  /** Где лежал корень игры в последней загрузке (для отчёта). */
  root: string;
  /** Пользователь согласился продолжить с неполным набором (с этапа 59 — только лаборатория, см. open.ts). */
  accepted: boolean;
  /** Этап 59: размер каждого файла (для реестра наборов); у хранилищ до этапа 59 нет. */
  sizes?: Record<string, number>;
  /** Этап 59: откуда последняя загрузка (цепочка источника). */
  origin?: string;
}

export interface FileStore {
  readonly kind: string;
  get(path: string): Promise<Uint8Array | undefined>;
  putMany(files: ReadonlyArray<readonly [string, Uint8Array]>): Promise<void>;
  getMeta(): Promise<StoreMeta | undefined>;
  setMeta(meta: StoreMeta): Promise<void>;
  /** «Забыть файлы»: стереть всё. */
  clear(): Promise<void>;
}

export function memoryStore(): FileStore {
  const files = new Map<string, Uint8Array>();
  let meta: StoreMeta | undefined;
  return {
    kind: 'память',
    get: async p => files.get(p),
    async putMany(fs) { for (const [p, b] of fs) files.set(p, b); },
    getMeta: async () => meta && structuredClone(meta),
    async setMeta(m) { meta = structuredClone(m); },
    async clear() { files.clear(); meta = undefined; },
  };
}
