// Этап 61: библиотека роликов — хранилище + фоновая очередь + импорт + запись в реестре наборов. Реализует шов VideoLibrary
// (library.ts) для проигрывателя: get(имя) — готовый WebM или undefined (не готов — ролик просится следующим в очередь).
// Чистый код: хранилище, перекодировщик, реестр и «сервер» — швы. Браузерная сборка — ./open.ts.
//   Локальный режим (файлы с сервера): server.base — каталог роликов на дев-сервере (`<base>manifest.json`, `<base><имя>.mpg`);
//   при открытии библиотека тянет недостающие исходники в ту же очередь. Нет каталога / пустой манифест — роликов нет.

import { blobSource, type RandomAccess } from '../zip.ts';
import type { StorageProbe } from '../quota.ts';
import { videoSetRecord, VIDEO_SET_ID, type SetRegistry } from '../sets.ts';
import type { SourceEntry } from '../source.ts';
import type { VideoLibrary } from './library.ts';
import { ALL_VIDEO_CLIPS, clipSpec, orderOf, TUTORIAL_CLIPS, VIDEO_CLIPS, VIDEO_MANIFEST_ID, videoPathOf } from './manifest.ts';
import { copyVideoSources, type VideoCopyReport, type VideoSource } from './import.ts';
import { VideoQueue, type Transcoder, type VideoProgress } from './queue.ts';
import type { VideoStore } from './store.ts';

/** Манифест роликов дев-сервера: `GET <base>manifest.json`. */
export interface ServedVideoManifest { format: 1; clips: { name: string; size: number }[] }
export const VIDEO_SERVER_MANIFEST = 'manifest.json';

export interface VideoLibraryDeps {
  store: VideoStore;
  /** Нет — браузер не умеет кодировать: ролики не копируются и не перекодируются. */
  transcoder?: Transcoder;
  /** Реестр наборов (запись «ролики»); функция — берётся лениво. */
  sets?: SetRegistry | null | (() => Promise<SetRegistry | null>);
  storage?: StorageProbe;
  /** Дев-сервер с роликами (локальный режим). */
  server?: { base: string; fetch?: typeof fetch };
}

export interface VideoLibraryHandle extends VideoLibrary {
  readonly store: VideoStore;
  readonly queue: VideoQueue;
  /** Браузер умеет кодировать. */
  readonly canEncode: boolean;
  /** Готов ли ролик (без перестановки очереди, в отличие от get). */
  ready(name: string): Promise<boolean>;
  progress(): VideoProgress;
  subscribe(f: () => void): () => void;
  /** Скопировать исходники (импорт) и поставить в очередь. Не бросает. */
  importSources(files: readonly VideoSource[], opts?: { storage?: StorageProbe }): Promise<VideoCopyReport>;
  /** Забыть ролики: прервать перекодирование и копирование, стереть хранилище (запись реестра — забота реестра). */
  forget(): Promise<void>;
  /** Записать набор «ролики» в реестр по хранилищу (нет роликов — ничего). */
  record(): Promise<void>;
  /** Дождаться: начальная подкачка с сервера и очередь пусты (тесты, замеры). */
  settled(): Promise<void>;
}

export function createVideoLibrary(d: VideoLibraryDeps): VideoLibraryHandle {
  const { store } = d;
  let copyCtl = new AbortController();
  let copying: Promise<unknown> = Promise.resolve();
  const registry = async (): Promise<SetRegistry | null> => {
    try { return typeof d.sets === 'function' ? await d.sets() : d.sets ?? null; } catch { return null; }
  };
  const record = async () => {
    try {
      const reg = await registry();
      if (!reg) return;
      const recs = await store.list();
      const first = [...recs].sort((a, b) => orderOf(a.name) - orderOf(b.name))[0];
      // этап 97: уроки туториала есть в хранилище — набор полон, когда готовы и они (17); нет ни одного — по роликам Prophecy (10)
      const total = recs.some(r => TUTORIAL_CLIPS.some(c => c.name === r.name)) ? ALL_VIDEO_CLIPS.length : VIDEO_CLIPS.length;
      const r = videoSetRecord(VIDEO_MANIFEST_ID, total, recs, { kind: first?.origin ?? '', name: 'movie/' });
      if (r) await reg.record(r);
    } catch { /* реестр не обязателен */ }
  };
  const queue = new VideoQueue(store, d.transcoder, { seconds: n => clipSpec(n)?.seconds, onSettled: () => record(), storage: d.storage }); // замечание 64: запас под сохранения

  // импорт — по одному (второй ждёт первый)
  const importSources = (files: readonly VideoSource[], opts: { storage?: StorageProbe } = {}): Promise<VideoCopyReport> => {
    const signal = copyCtl.signal;
    const run = copying.then(async (): Promise<VideoCopyReport> => {
      if (!d.transcoder || !files.length) return { copied: [], kept: [], same: [], errors: [] };
      const rep = await copyVideoSources(files, store, {
        storage: opts.storage ?? d.storage, signal,
        onProgress: p => { queue.copying = p.name ? p : undefined; queue.emit(); },
        onCopied: () => { void queue.kick(); },
      });
      queue.copying = undefined;
      await queue.refresh();
      if (!signal.aborted) await record();
      void queue.kick();
      return rep;
    }).catch(e => ({ copied: [], kept: [], same: [], errors: [String(e)] }));
    copying = run;
    return run;
  };

  /** Локальный режим: недостающие исходники — с дев-сервера. */
  const pull = async () => {
    const s = d.server;
    if (!s || !d.transcoder) return;
    const f = s.fetch ?? fetch;
    const sig = copyCtl.signal;
    try {
      const res = await f(s.base + VIDEO_SERVER_MANIFEST);
      if (!res.ok) return;
      const m = await res.json() as ServedVideoManifest;
      const have = new Map((await store.list()).map(r => [r.name, r]));
      for (const c of [...m.clips ?? []].sort((a, b) => orderOf(a.name) - orderOf(b.name))) {
        if (sig.aborted) return;
        if (!clipSpec(c.name) || have.get(c.name)?.sourceBytes === c.size) continue;
        const r = await f(s.base + c.name + '.mpg');
        if (!r.ok || sig.aborted) continue;
        const blob = await r.blob();
        const src: RandomAccess = blobSource(blob);
        const entry: SourceEntry = { path: videoPathOf(c.name), size: blob.size, blob, access: () => src, read: async () => new Uint8Array(await blob.arrayBuffer()) };
        await importSources([{ name: c.name, path: entry.path, size: blob.size, entry, origin: 'сервер' }]);
      }
    } catch { /* сервер без роликов — роликов нет */ }
  };

  const start = pull().then(() => queue.kick());

  return {
    store, queue, canEncode: !!d.transcoder,
    async get(name) {
      try {
        const n = name.toLowerCase();
        const r = await store.get(n);
        if (r?.state === 'ready') return await store.ready(n);
        if (r?.state === 'source') queue.prefer(n);
      } catch { /* нет хранилища — нет роликов */ }
      return undefined;
    },
    async ready(name) {
      try { return (await store.get(name.toLowerCase()))?.state === 'ready'; } catch { return false; }
    },
    progress: () => queue.progress(),
    subscribe: f => queue.subscribe(f),
    importSources,
    async forget() {
      copyCtl.abort();
      copyCtl = new AbortController();
      queue.stop();
      try {
        await copying.catch(() => undefined);
        await queue.idle();
        await store.clear();
      } finally {
        queue.resume();
        await queue.refresh();
      }
    },
    record,
    async settled() {
      await start;
      await copying;
      await queue.idle();
    },
  };
}
