// Только браузер: хранилище загруженных файлов игры в IndexedDB (интерфейс FileStore — store.ts). Покрывается Playwright.

import { sameContent, type FileStore, type PutIfResult, type StoreMeta } from './store.ts';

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
  const bytes = (v: Uint8Array | ArrayBuffer | undefined) => (v === undefined ? undefined : v instanceof Uint8Array ? v : new Uint8Array(v));
  return {
    kind: `IndexedDB ${name}`,
    async get(p) {
      return bytes(await req(tx([FILES], 'readonly').objectStore(FILES).get(p)) as Uint8Array | ArrayBuffer | undefined);
    },
    // этап 74: get → сравнить → put в одной транзакции readwrite — запись игры (putMany) не вклинится между сравнением и записью
    async putIf(p, expected, b) {
      const t = tx([FILES], 'readwrite'), fin = done(t), s = t.objectStore(FILES), r = s.get(p);
      const res = new Promise<PutIfResult>((ok, fail) => {
        r.onerror = () => fail(r.error);
        r.onsuccess = () => {
          const now = bytes(r.result as Uint8Array | ArrayBuffer | undefined);
          if (!sameContent(now, expected)) { ok({ ok: false, now }); return; }
          s.put(b, p); // в той же транзакции, синхронно в обработчике — транзакция ещё активна
          ok({ ok: true, now: b });
        };
      });
      return (await Promise.all([res, fin]))[0];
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
