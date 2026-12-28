// Этап 56: локальная копия файлов «с сервера» (файлы игры /game/ и музыка /music/) — чтобы повторный старт не качал их заново.
// Манифест берётся с сервера всегда (это проверка актуальности); у каждой записи копии — sha256 из манифеста, с которым она
// положена. Чтение: sha копии = sha манифеста — сеть не трогаем; иначе качаем только этот файл, при записи сверяем sha256.
// Сохранённым байтам доверяем (проверка — длина), не хешируем их при каждом старте: цена и разбор — stages/56-file-cache/out/research.md.
// Ошибка хранилища (квота, IndexedDB недоступна, приватное окно) — копия выключается до конца вкладки, файлы идут с сети.
// Хранилище — интерфейс CacheStore: память (тесты, здесь), IndexedDB (браузер, ./cache-idb.ts). Это отдельная база от
// «принеси свои» (idb.ts): сброс копии не трогает принесённые файлы и наоборот.

import { sha256Hex } from './files.ts';
import { count } from './count.ts';

/** Настройки локальной копии — в одном месте. */
export const LOCAL_COPY = {
  /** Имя базы IndexedDB (своя: не `theocracy-game-files` режима «принеси свои»). */
  dbName: 'theocracy-server-copy',
  /** Байт в «МБ» строки «локальная копия: N МБ». */
  mb: 1024 * 1024,
  /** Предел байт одной транзакции записи (пачка; больше — следующая транзакция). */
  batchBytes: 16 * 1024 * 1024,
  /** Ключ дорожки музыки содержит этот каталог (`<base>music/…`; у файлов игры — `<base>game/…`): строка считает их отдельно. */
  musicDir: '/music/',
} as const;

export interface CacheIndexEntry {
  /** sha256 из манифеста, с которым запись положена (и сверена при записи). */
  sha256: string;
  size: number;
}

/** Хранилище локальной копии: оглавление (ключ → sha и размер) читается целиком при открытии, байты — по ключу. */
export interface CacheStore {
  readonly kind: string;
  index(): Promise<Map<string, CacheIndexEntry>>;
  get(key: string): Promise<Uint8Array | undefined>;
  /** Записать пачку одной транзакцией (оглавление и байты вместе). */
  putMany(items: ReadonlyArray<{ key: string; entry: CacheIndexEntry; bytes: Uint8Array }>): Promise<void>;
  deleteMany(keys: readonly string[]): Promise<void>;
  clear(): Promise<void>;
}

/** Хранилище в памяти (тесты). `quota` — предел байт: больше — QuotaExceededError, как у браузера. */
export function memoryCacheStore(opts: { quota?: number } = {}): CacheStore & { bytes: Map<string, Uint8Array>; idx: Map<string, CacheIndexEntry> } {
  const bytes = new Map<string, Uint8Array>(), idx = new Map<string, CacheIndexEntry>();
  const used = () => [...bytes.values()].reduce((a, b) => a + b.length, 0);
  return {
    kind: 'memory', bytes, idx,
    index: async () => new Map(idx),
    get: async k => bytes.get(k),
    async putMany(items) {
      const add = items.reduce((a, i) => a + i.bytes.length - (bytes.get(i.key)?.length ?? 0), 0);
      if (opts.quota !== undefined && used() + add > opts.quota) throw new DOMException('no space', 'QuotaExceededError');
      for (const i of items) { bytes.set(i.key, i.bytes); idx.set(i.key, { ...i.entry }); }
    },
    async deleteMany(keys) { for (const k of keys) { bytes.delete(k); idx.delete(k); } },
    async clear() { bytes.clear(); idx.clear(); },
  };
}

export interface LocalCopyStats {
  /** Всего записей (файлы игры + дорожки). */
  files: number;
  /** Из них дорожек музыки (ключ с LOCAL_COPY.musicDir); файлов игры — files − tracks. */
  tracks: number;
  bytes: number;
  /** Копия выключена (ошибка хранилища) — почему; иначе null. */
  off: string | null;
  /** Чтений из копии и с сети за вкладку (для отчёта и e2e). */
  hits: number;
  misses: number;
}

/** Локальная копия поверх CacheStore: оглавление в памяти, записи — фоном пачками. */
export class LocalCopy {
  readonly store: CacheStore;
  private readonly idx: Map<string, CacheIndexEntry>;
  private queue: { key: string; sha256: string; bytes: Uint8Array }[] = [];
  private writing: Promise<void> = Promise.resolve();
  private off: string | null = null;
  private hits = 0;
  private misses = 0;
  private readonly listeners = new Set<() => void>();

  private constructor(store: CacheStore, idx: Map<string, CacheIndexEntry>) { this.store = store; this.idx = idx; }

  static async open(store: CacheStore): Promise<LocalCopy> { return new LocalCopy(store, await store.index()); }

  stats(): LocalCopyStats {
    let bytes = 0, tracks = 0;
    for (const [k, e] of this.idx) { bytes += e.size; if (k.includes(LOCAL_COPY.musicDir)) tracks++; }
    return { files: this.idx.size, tracks, bytes, off: this.off, hits: this.hits, misses: this.misses };
  }

  /** Подписка на изменения (запись, сброс, выключение); вернуть — отписка. */
  subscribe(fn: () => void): () => void { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private changed(): void { for (const f of this.listeners) f(); }

  private disable(e: unknown): void {
    if (this.off) return;
    this.off = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    this.queue = [];
    this.changed();
  }

  /** Байты записи `key`, если она положена с этим sha256 и цела (длина); иначе undefined (качать с сети). */
  async get(key: string, sha256: string): Promise<Uint8Array | undefined> {
    const e = this.idx.get(key);
    if (!e || e.sha256 !== sha256) { this.misses++; return undefined; }
    let b: Uint8Array | undefined;
    try { b = await this.store.get(key); } catch { b = undefined; }
    if (b && b.length === e.size) { this.hits++; return b; }
    this.idx.delete(key); // битая или неполная — докачается и перезапишется
    this.misses++;
    return undefined;
  }

  /** Положить скачанное (фоном): sha256 байт не совпал с манифестом — не кладём. Ошибка записи — копия выключается. */
  put(key: string, sha256: string, bytes: Uint8Array): void {
    if (this.off) return;
    this.queue.push({ key, sha256, bytes });
    if (this.queue.length === 1) this.writing = this.writing.then(() => this.drain());
  }

  private async drain(): Promise<void> {
    while (this.queue.length && !this.off) {
      const batch: typeof this.queue = [];
      let n = 0;
      while (this.queue.length && (batch.length === 0 || n + this.queue[0].bytes.length <= LOCAL_COPY.batchBytes)) {
        const q = this.queue.shift()!;
        batch.push(q); n += q.bytes.length;
      }
      const items: { key: string; entry: CacheIndexEntry; bytes: Uint8Array }[] = [];
      for (const q of batch) if (await sha256Hex(q.bytes) === q.sha256) items.push({ key: q.key, entry: { sha256: q.sha256, size: q.bytes.length }, bytes: q.bytes });
      if (!items.length) continue;
      try {
        await this.store.putMany(items);
        for (const i of items) this.idx.set(i.key, i.entry);
        this.changed();
      } catch (e) { this.disable(e); }
    }
  }

  /** Дождаться фоновых записей (тесты, сброс). */
  flush(): Promise<void> { return this.writing; }

  /** Убрать записи с префиксом `prefix`, которых нет в манифесте или чей sha другой (фоном; ошибки — молча). */
  prune(prefix: string, sums: ReadonlyMap<string, string>): void {
    const drop = [...this.idx].filter(([k, e]) => k.startsWith(prefix) && sums.get(k.slice(prefix.length)) !== e.sha256).map(([k]) => k);
    if (!drop.length) return;
    for (const k of drop) this.idx.delete(k);
    this.writing = this.writing.then(() => this.store.deleteMany(drop)).catch(() => {}).then(() => this.changed());
  }

  /** «Сбросить»: стереть копию. Дальше копия снова пополняется тем, что читается с сети. */
  async reset(): Promise<void> {
    this.queue = [];
    await this.writing;
    this.idx.clear();
    try { await this.store.clear(); } catch (e) { this.disable(e); }
    this.changed();
  }
}

/** Строка под кадром: файлы игры и дорожки музыки отдельно (дорожка меню после «сбросить» законно ложится снова). */
export function localCopyLine(s: LocalCopyStats): string {
  const mb = (s.bytes / LOCAL_COPY.mb).toFixed(1);
  return `local copy: ${mb} MB (${count(s.files - s.tracks, 'game file')}, ${count(s.tracks, 'track')})${s.off ? `; off — ${s.off}, files come from the server` : ''}`;
}
