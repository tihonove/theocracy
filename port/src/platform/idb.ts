// Только браузер: хранилище загруженных файлов игры в IndexedDB (интерфейс FileStore — store.ts). Покрывается Playwright.

import type { FileStore, StoreMeta } from './store.ts';

const FILES = 'files', META = 'meta', META_KEY = 'state';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, fail) => { tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error); tx.onabort = () => fail(tx.error); });
}

/** Хранилище в IndexedDB (база `name`, по умолчанию `theocracy-game-files`). */
export async function idbStore(name = 'theocracy-game-files', idb: IDBFactory = indexedDB): Promise<FileStore> {
  const open = idb.open(name, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore(FILES);
    open.result.createObjectStore(META);
  };
  const db = await req(open);
  const tx = (stores: string[], mode: IDBTransactionMode) => db.transaction(stores, mode);
  return {
    kind: `IndexedDB ${name}`,
    async get(p) {
      const v = await req(tx([FILES], 'readonly').objectStore(FILES).get(p)) as Uint8Array | ArrayBuffer | undefined;
      return v === undefined ? undefined : v instanceof Uint8Array ? v : new Uint8Array(v);
    },
    async putMany(fs) {
      const t = tx([FILES], 'readwrite');
      const s = t.objectStore(FILES);
      for (const [p, b] of fs) s.put(b, p);
      await done(t);
    },
    getMeta: async () => await req(tx([META], 'readonly').objectStore(META).get(META_KEY)) as StoreMeta | undefined,
    async setMeta(m) {
      const t = tx([META], 'readwrite');
      t.objectStore(META).put(m, META_KEY);
      await done(t);
    },
    async clear() {
      const t = tx([FILES, META], 'readwrite');
      t.objectStore(FILES).clear();
      t.objectStore(META).clear();
      await done(t);
    },
  };
}
