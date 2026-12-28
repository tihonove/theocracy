// Только браузер (этап 61): хранилище роликов в IndexedDB (интерфейс VideoStore — ./store.ts), своя база `theocracy-video`:
// «забыть ролики» не трогает файлы игры и музыку. Записи — в `clips` (ключ — имя), Blob исходника и WebM — в `blobs`
// (ключи `src:<имя>`, `webm:<имя>`): браузер держит их на диске, не в куче; Blob из базы играет в <video> напрямую.
// Браузер не кладёт Blob в базу (WebKit в частном/временном профиле — так под Playwright) — проверка при открытии, и тогда
// Blob хранятся байтами (ArrayBuffer) и при чтении собираются обратно в Blob (ролик на время чтения — в памяти).
// Покрывается Playwright (tests/e2e/build-user-video61.spec.ts; VIDEO61_ALL=1 — и Firefox, WebKit).

import { settle, type ClipRecord, type VideoStore } from './store.ts';

const CLIPS = 'clips', BLOBS = 'blobs';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
function done(tx: IDBTransaction): Promise<void> {
  const why = () => tx.error ?? new Error('IndexedDB: transaction aborted');
  return new Promise((ok, fail) => { tx.oncomplete = () => ok(); tx.onerror = () => fail(why()); tx.onabort = () => fail(why()); });
}
const SRC = (n: string) => `src:${n}`, WEBM = (n: string) => `webm:${n}`;

/** Как Blob лежит в базе: сам Blob или байты. */
type Stored = Blob | { bytes: ArrayBuffer; type: string };
const fromStored = (v: Stored | undefined): Blob | undefined => v === undefined || v instanceof Blob ? v : new Blob([v.bytes], { type: v.type });

/** Кладёт ли база Blob (пробная запись). */
async function blobsWork(db: IDBDatabase): Promise<boolean> {
  try {
    const t = db.transaction([BLOBS], 'readwrite');
    t.objectStore(BLOBS).put(new Blob(['probe']), 'probe');
    t.objectStore(BLOBS).delete('probe');
    await done(t);
    return true;
  } catch { return false; }
}

export async function idbVideoStore(name = 'theocracy-video', idb: IDBFactory = indexedDB): Promise<VideoStore> {
  const open = idb.open(name, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore(CLIPS, { keyPath: 'name' });
    open.result.createObjectStore(BLOBS);
  };
  const db = await req(open);
  const asBlob = await blobsWork(db);
  const toStored = async (b: Blob): Promise<Stored> => asBlob ? b : { bytes: await b.arrayBuffer(), type: b.type };
  const tx = (mode: IDBTransactionMode) => db.transaction([CLIPS, BLOBS], mode);
  /** Перевести запись из source (тот же исходник) — в одной транзакции с правкой Blob. */
  const transit = async (n: string, sha: string, patch: Partial<ClipRecord>, blob?: Blob): Promise<boolean> => {
    const webm = blob && await toStored(blob);
    const t = tx('readwrite');
    const c = t.objectStore(CLIPS), b = t.objectStore(BLOBS);
    const r = settle(await req(c.get(n)) as ClipRecord | undefined, sha, patch);
    if (r) {
      c.put(r);
      b.delete(SRC(n));
      if (webm) b.put(webm, WEBM(n));
    }
    await done(t);
    return !!r;
  };
  return {
    kind: `IndexedDB ${name}${asBlob ? '' : ' (as bytes)'}`,
    list: async () => await req(tx('readonly').objectStore(CLIPS).getAll()) as ClipRecord[],
    get: async n => await req(tx('readonly').objectStore(CLIPS).get(n)) as ClipRecord | undefined,
    async putSource(rec, blob) {
      const v = await toStored(blob);
      const t = tx('readwrite');
      t.objectStore(CLIPS).put({ ...rec, state: 'source' });
      t.objectStore(BLOBS).put(v, SRC(rec.name));
      t.objectStore(BLOBS).delete(WEBM(rec.name));
      await done(t);
    },
    source: async n => fromStored(await req(tx('readonly').objectStore(BLOBS).get(SRC(n))) as Stored | undefined),
    putReady: (n, sha, webm, info) => transit(n, sha, { ...info, state: 'ready', webmBytes: webm.size, error: undefined }, webm),
    setError: (n, sha, message) => transit(n, sha, { state: 'error', error: message }),
    async ready(n) {
      const t = tx('readonly');
      const r = await req(t.objectStore(CLIPS).get(n)) as ClipRecord | undefined;
      return r?.state === 'ready' ? fromStored(await req(t.objectStore(BLOBS).get(WEBM(n))) as Stored | undefined) : undefined;
    },
    async clear() {
      const t = tx('readwrite');
      t.objectStore(CLIPS).clear();
      t.objectStore(BLOBS).clear();
      await done(t);
    },
  };
}
