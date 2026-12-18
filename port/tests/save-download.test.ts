// Этап 77, критерий 4: «скачать сохранение» (src/app/save-download.ts) без браузера — имя файла слота, байты ровно те, что в
// хранилище, пустой слот — null, подписи выбора слота. Страница целиком — tests/e2e/save-download-77-game.spec.ts.
// Идёт без файлов игры (CI-набор).
import { describe, expect, it } from 'vitest';
import { memoryStore } from '../src/platform/store.ts';
import { slotPath } from '../src/app/session.ts';
import { slotFile, slotFileName, slotOptionLabels } from '../src/app/save-download.ts';
import { SAVE_SLOTS } from '../src/view/index.ts';

/** Сохранение с именем позиции в первых 64 байтах (как пишет игра; slotTitle читает их). */
function fakeSave(title: string, tail: number[]): Uint8Array {
  const b = new Uint8Array(64 + tail.length); // число: заголовок имени позиции
  b.set(new TextEncoder().encode(title));
  b.set(tail, 64);
  return b;
}

describe('скачать сохранение', () => {
  it('имя файла — как слот в хранилище: save00.tsg … save09.tsg', () => {
    expect(slotFileName(0)).toBe('save00.tsg');
    expect(slotFileName(3)).toBe('save03.tsg');
    expect(slotFileName(SAVE_SLOTS - 1)).toBe(`save0${SAVE_SLOTS - 1}.tsg`);
    for (let i = 0; i < SAVE_SLOTS; i++) expect(slotPath(i).endsWith(`/${slotFileName(i)}`)).toBe(true);
  });

  it('байты файла — ровно байты слота; пустой слот — null', async () => {
    const s = memoryStore(), bytes = fakeSave('My position', [0, 255, 7, 0, 13, 10]);
    await s.putMany([[slotPath(3), bytes]]);
    const f = await slotFile(s, 3);
    expect(f?.name).toBe('save03.tsg');
    expect(Array.from(f!.bytes)).toEqual(Array.from(bytes));
    expect(await slotFile(s, 2)).toBeNull();
    await s.putMany([[slotPath(5), new Uint8Array(0)]]);
    expect(await slotFile(s, 5)).toBeNull(); // пустой файл — тоже «пусто»
  });

  it('подписи слотов: номер с 1, имя позиции или «пусто»', async () => {
    const s = memoryStore();
    await s.putMany([[slotPath(0), fakeSave('Prophecy 1', [1])]]);
    const l = await slotOptionLabels(s);
    expect(l).toHaveLength(SAVE_SLOTS);
    expect(l[0]).toMatch(/^1 — /);
    expect(l[0]).toBe('1 — Prophecy 1');
    expect(l[1]).toBe('2 — пусто');
  });
});
