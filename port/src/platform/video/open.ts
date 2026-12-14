// Только браузер (этап 61): библиотека роликов страницы — IndexedDB (./idb.ts) + перекодирование в воркере
// (./worker-transcoder.ts) + реестр наборов (../sets-idb.ts). Одна на страницу: экран импорта и проигрыватель видят одну
// очередь. Покрывается Playwright (tests/e2e/build-user-video61.spec.ts).
//
//   pageVideoLibrary(opts?) — библиотека страницы (первый вызов задаёт настройки; IndexedDB недоступна — null);
//     opts.serverBase — локальный режим: каталог роликов дев-сервера (`<BASE_URL>video/`), недостающие исходники
//     тянутся оттуда в очередь. Сборка «принеси свои» — без serverBase: ролики только из импорта.
//   Подключение в оболочке: `const lib = await pageVideoLibrary(); lib?.get('intro')` → Blob WebM | undefined.

import { pageSets } from '../sets-idb.ts';
import { idbVideoStore } from './idb.ts';
import { createVideoLibrary, type VideoLibraryHandle } from './library-core.ts';
import { setPageSlot, pageSlot } from './page-slot.ts';
import { browserCanTranscode, workerTranscoder } from './worker-transcoder.ts';
import { browserStorage } from '../quota.ts';

export interface OpenVideoOptions {
  /** Локальный режим: каталог роликов дев-сервера (с «/» на конце). */
  serverBase?: string;
}

/** Новая библиотека (тесты; страница — pageVideoLibrary). */
export async function openVideoLibrary(o: OpenVideoOptions = {}): Promise<VideoLibraryHandle> {
  const [store, can] = await Promise.all([idbVideoStore(), browserCanTranscode()]);
  const lib = createVideoLibrary({ store, transcoder: can ? workerTranscoder() : undefined, sets: pageSets, storage: browserStorage(),
    server: o.serverBase ? { base: o.serverBase } : undefined });
  // страница уходит — текущий ролик прерывается без пометки «ошибка» (воркер умирает вместе со страницей); исходник ждёт
  addEventListener('pagehide', () => lib.queue.stop());
  return lib;
}

/** Библиотека страницы (одна); недоступна (нет IndexedDB) — null. Не бросает. */
export function pageVideoLibrary(o: OpenVideoOptions = {}): Promise<VideoLibraryHandle | null> {
  return pageSlot() ?? setPageSlot(openVideoLibrary(o).catch(() => null));
}
