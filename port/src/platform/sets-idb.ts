// Только браузер (этап 59): записи реестра наборов в IndexedDB (интерфейс SetIndex — sets.ts) — отдельная база
// `theocracy-sets`; прежние базы файлов (theocracy-game-files, theocracy-music) не трогаются. Покрывается Playwright.
// pageSets() — реестр страницы с владельцами «игра» (idbStore), «музыка» (idbMusicStore) и «ролики» (этап 61: библиотека
// страницы — остановить очередь и стереть; не открыта — сама база theocracy-video).

import { setRegistry, type SetIndex, type SetRecord, type SetRegistry } from './sets.ts';
import { idbStore } from './idb.ts';
import { idbMusicStore } from './music-idb.ts';
import { idbVideoStore } from './video/idb.ts';
import { pageSlot } from './video/page-slot.ts';

const SETS = 'sets';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, fail) => { tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error); tx.onabort = () => fail(tx.error); });
}

export async function idbSetIndex(name = 'theocracy-sets', idb: IDBFactory = indexedDB): Promise<SetIndex> {
  const open = idb.open(name, 1);
  open.onupgradeneeded = () => { open.result.createObjectStore(SETS, { keyPath: 'id' }); };
  const db = await req(open);
  const write = async (f: (s: IDBObjectStore) => void) => { const t = db.transaction([SETS], 'readwrite'); f(t.objectStore(SETS)); await done(t); };
  return {
    kind: `IndexedDB ${name}`,
    all: async () => await req(db.transaction([SETS], 'readonly').objectStore(SETS).getAll()) as SetRecord[],
    get: async id => await req(db.transaction([SETS], 'readonly').objectStore(SETS).get(id)) as SetRecord | undefined,
    put: r => write(s => { s.put(r); }),
    delete: id => write(s => { s.delete(id); }),
  };
}

let page: Promise<SetRegistry | null> | undefined;
/** Реестр наборов страницы (один на страницу); IndexedDB недоступна — null. */
export function pageSets(): Promise<SetRegistry | null> {
  return (page ??= (async () => {
    try {
      const [index, game, music] = await Promise.all([idbSetIndex(), idbStore(), idbMusicStore()]);
      const video = { async clear() {
        const lib = await pageSlot();
        if (lib) await lib.forget(); else await (await idbVideoStore()).clear();
      } };
      return setRegistry(index, { game, music, video });
    } catch { return null; }
  })());
}
