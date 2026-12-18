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
  /** Этап 74: записать bytes по пути, только если там сейчас ровно expected (undefined — файла нет), — одной неделимой
   *  операцией (IndexedDB: get → сравнить → put в одной транзакции readwrite). → записано ли и что там теперь. Нужно облаку:
   *  игрок мог сохранить в слот, пока клиент ждал сеть, — запись поверх свежего сохранения невозможна. */
  putIf(path: string, expected: Uint8Array | undefined, bytes: Uint8Array): Promise<PutIfResult>;
  getMeta(): Promise<StoreMeta | undefined>;
  setMeta(meta: StoreMeta): Promise<void>;
  /** «Забыть файлы»: стереть всё. */
  clear(): Promise<void>;
}

export interface PutIfResult { ok: boolean; now: Uint8Array | undefined }

/** Те же байты (undefined — «файла нет», равен только undefined). Побайтно — сильнее сравнения хэшей. */
export function sameContent(a: Uint8Array | undefined, b: Uint8Array | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function memoryStore(): FileStore {
  const files = new Map<string, Uint8Array>();
  let meta: StoreMeta | undefined;
  return {
    kind: 'память',
    get: async p => files.get(p),
    async putMany(fs) { for (const [p, b] of fs) files.set(p, b); },
    async putIf(p, expected, b) { // без await внутри: сравнение и запись неделимы
      const now = files.get(p);
      if (!sameContent(now, expected)) return { ok: false, now };
      files.set(p, b);
      return { ok: true, now: b };
    },
    getMeta: async () => meta && structuredClone(meta),
    async setMeta(m) { meta = structuredClone(m); },
    async clear() { files.clear(); meta = undefined; },
  };
}
