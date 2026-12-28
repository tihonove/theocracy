// Чтение и запись сохранения (init.dat и .tsg) без потерь: writeSave(readSave(b)) ≡ b побайтно (тест на всех образцах).
// Нормализация «загрузка → сохранение меняет 4266 байт» (Д-1) — НЕ в кодеке: отдельный шаг поверх модели
// loadNormalize (normalize.ts: члены отрядов в обратном порядке, как cManList::Load), кодек остаётся тождественным.

import { ReadIo, SaveFormatError, WriteIo, type ByteStats } from './io.ts';
import { saveData } from './codec.ts';
import type { SaveData } from './types.ts';

export { SaveFormatError, type ByteStats } from './io.ts';
export { SAVE_MAGIC, TITLE_SIZE, TRIBES, CASTE_COUNT, RESOURCES, SPHERES, manExtraOf, isWorkerCaste } from './codec.ts';
export * from './types.ts';
export { freePromotedCells, loadNormalize, withTitle } from './normalize.ts';

/** Разобрать сохранение; лишние байты в конце — ошибка. */
export function readSave(bytes: Uint8Array): SaveData { return readSaveWithStats(bytes).data; }

/** То же + учёт байтов: named / struct / unknown / opaque. */
export function readSaveWithStats(bytes: Uint8Array): { data: SaveData; stats: ByteStats } {
  const io = new ReadIo(bytes);
  const data = saveData(io);
  if (io.remaining) throw new SaveFormatError(`parsing finished with ${io.remaining} byte${io.remaining === 1 ? '' : 's'} left`, io.pos);
  return { data, stats: io.stats };
}

/** Записать сохранение в родной формат. */
export function writeSave(data: SaveData): Uint8Array {
  const io = new WriteIo();
  saveData(io, data);
  return io.result();
}

/** Имя позиции из заголовка (до первого \0, latin1). */
export function saveTitle(data: SaveData): string {
  let s = '';
  for (const c of data.title) { if (!c) break; s += String.fromCharCode(c); }
  return s;
}
