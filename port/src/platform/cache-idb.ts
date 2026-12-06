// Только браузер (этап 56): хранилище локальной копии файлов «с сервера» в IndexedDB (интерфейс CacheStore — cache.ts).
// Две таблицы: index (ключ → sha256 и размер; читается целиком при открытии) и bytes. Запись — одной транзакцией в обе.
// Чтения байт собираются в пачку (одна транзакция на пачку): вход в провинцию читает сотни файлов разом. Покрывается Playwright.

import { LocalCopy, LOCAL_COPY, type CacheIndexEntry, type CacheStore } from './cache.ts';

const INDEX = 'index', BYTES = 'bytes';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, fail) => { tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error); tx.onabort = () => fail(tx.error); });
}

export async function idbCacheStore(name: string = LOCAL_COPY.dbName, idb: IDBFactory = indexedDB): Promise<CacheStore> {
  const open = idb.open(name, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore(INDEX);
    open.result.createObjectStore(BYTES);
  };
  const db = await req(open);
  let pending: { key: string; ok(b: Uint8Array | undefined): void; fail(e: unknown): void }[] = [];
  const flushGets = () => {
    const batch = pending;
    pending = [];
    let t: IDBTransaction;
    try { t = db.transaction([BYTES], 'readonly'); } catch (e) { for (const p of batch) p.fail(e); return; }
    const s = t.objectStore(BYTES);
    for (const p of batch) {
      const r = s.get(p.key);
      r.onsuccess = () => { const v = r.result as Uint8Array | ArrayBuffer | undefined; p.ok(v === undefined ? undefined : v instanceof Uint8Array ? v : new Uint8Array(v)); };
      r.onerror = () => p.fail(r.error);
    }
  };
  return {
    kind: `IndexedDB ${name}`,
    async index() {
      const t = db.transaction([INDEX], 'readonly'), s = t.objectStore(INDEX);
      const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
      return new Map(keys.map((k, i) => [String(k), vals[i] as CacheIndexEntry]));
    },
    get: key => new Promise((ok, fail) => {
      if (pending.push({ key, ok, fail }) === 1) setTimeout(flushGets, 0);
    }),
    async putMany(items) {
      const t = db.transaction([INDEX, BYTES], 'readwrite');
      const ix = t.objectStore(INDEX), by = t.objectStore(BYTES);
      for (const i of items) { by.put(i.bytes, i.key); ix.put(i.entry, i.key); }
      await done(t);
    },
    async deleteMany(keys) {
      const t = db.transaction([INDEX, BYTES], 'readwrite');
      for (const k of keys) { t.objectStore(INDEX).delete(k); t.objectStore(BYTES).delete(k); }
      await done(t);
    },
    async clear() {
      const t = db.transaction([INDEX, BYTES], 'readwrite');
      t.objectStore(INDEX).clear(); t.objectStore(BYTES).clear();
      await done(t);
    },
  };
}

let shared: Promise<LocalCopy | null> | undefined;
/** Локальная копия страницы (одна на страницу: файлы игры и музыка). IndexedDB недоступна — null (всё с сети). */
export function pageLocalCopy(): Promise<LocalCopy | null> {
  return (shared ??= (async () => {
    try {
      const copy = await LocalCopy.open(await idbCacheStore());
      void navigator.storage?.persist?.().catch(() => false); // просьба не вытеснять копию; отказ — не ошибка
      return copy;
    } catch (e) {
      console.info(`локальная копия недоступна: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  })());
}
