// Этап 77, критерий 4: «скачать сохранение» на странице игры — байты слота из хранилища (IndexedDB) файлом saveNN.tsg, чтобы
// человек мог приложить сохранение к замечанию. Вне кадра (DOM рядом с «свой .tsg в слот»), симуляцию и кадр не трогает.
// Логика (имя файла, байты, подписи слотов) — здесь, без DOM (node-тест tests/save-download.test.ts); кнопка — main.ts;
// путь целиком — tests/e2e/save-download-77-game.spec.ts.

import type { FileStore } from '../platform/store.ts';
import { SAVE_SLOTS, slotTitle } from '../view/index.ts';
import { slotPath } from './session.ts';

/** Имя файла для слота i (0…9) — то же, под которым слот лежит в хранилище: save00.tsg … save09.tsg. */
export const slotFileName = (i: number): string => slotPath(i).slice(slotPath(i).lastIndexOf('/') + 1);

/** Байты слота i и имя файла; пустой слот — null. */
export async function slotFile(store: Pick<FileStore, 'get'>, i: number): Promise<{ name: string; bytes: Uint8Array } | null> {
  const bytes = await store.get(slotPath(i));
  return bytes && bytes.length > 0 ? { name: slotFileName(i), bytes } : null;
}

/** Подписи пунктов выбора слота: «N — имя позиции» или «N — пусто» (номер — как в окне Load, с 1). */
export async function slotOptionLabels(store: Pick<FileStore, 'get'>): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < SAVE_SLOTS; i++) {
    const b = await store.get(slotPath(i));
    out.push(`${i + 1} — ${b && b.length > 0 ? (slotTitle(b) || '(без имени)') : 'пусто'}`);
  }
  return out;
}

/** Отдать байты браузеру файлом (Blob + <a download>). Только браузер. */
export function downloadFile(name: string, bytes: Uint8Array): void {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // число: мс — ссылка живёт, пока браузер забирает файл
}
