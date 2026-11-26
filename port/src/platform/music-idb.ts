// Хранилище принесённой музыки в IndexedDB (этап 22; интерфейс MusicStore — music-import.ts). Отдельная база от файлов
// игры (idb.ts): «забыть файлы игры» не трогает музыку и наоборот. Дорожки — Blob: браузер держит их на диске, не в куче.

import type { MusicStore, MusicStoreMeta } from './music-import.ts';

const TRACKS = 'tracks', META = 'meta', META_KEY = 'state';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, fail) => { tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error); tx.onabort = () => fail(tx.error); });
}

/** Хранилище музыки в IndexedDB (база `name`, по умолчанию `theocracy-music`). */
export async function idbMusicStore(name = 'theocracy-music', idb: IDBFactory = indexedDB): Promise<MusicStore> {
  const open = idb.open(name, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore(TRACKS);
    open.result.createObjectStore(META);
  };
  const db = await req(open);
  const tx = (stores: string[], mode: IDBTransactionMode) => db.transaction(stores, mode);
  return {
    kind: `IndexedDB ${name}`,
    get: async t => await req(tx([TRACKS], 'readonly').objectStore(TRACKS).get(t)) as Blob | undefined,
    async put(t, b) {
      const x = tx([TRACKS], 'readwrite');
      x.objectStore(TRACKS).put(b, t);
      await done(x);
    },
    getMeta: async () => await req(tx([META], 'readonly').objectStore(META).get(META_KEY)) as MusicStoreMeta | undefined,
    async setMeta(m) {
      const x = tx([META], 'readwrite');
      x.objectStore(META).put(m, META_KEY);
      await done(x);
    },
    async clear() {
      const x = tx([TRACKS, META], 'readwrite');
      x.objectStore(TRACKS).clear();
      x.objectStore(META).clear();
      await done(x);
    },
  };
}
