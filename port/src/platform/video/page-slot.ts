// Этап 61: место для библиотеки роликов страницы (одна на страницу). Отдельным файлом, чтобы реестр наборов (../sets-idb.ts)
// мог найти уже открытую библиотеку («забыть ролики» — остановить очередь), не импортируя ./open.ts (цикл). Чистый код.

import type { VideoLibraryHandle } from './library-core.ts';

let slot: Promise<VideoLibraryHandle | null> | undefined;

export function pageSlot(): Promise<VideoLibraryHandle | null> | undefined {
  return slot;
}

export function setPageSlot(p: Promise<VideoLibraryHandle | null>): Promise<VideoLibraryHandle | null> {
  return slot = p;
}
