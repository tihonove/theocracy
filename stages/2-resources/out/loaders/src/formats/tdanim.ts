// data/tdanim/tablejoN.txt (N=2..5): таблица диапазонов кадров для анимации «tablejo» (табло/вывеска ❓). Контейнер RSA4096.
// Строка: «id [ from - to ]».
//
// Родной загрузчик (theocracy.real, 📖): код у 0x8078938 (внутри большой функции рядом с RollingDemoFrame):
//   cTextFile::OpenR, CountLines, для каждой строки ReadLine(buf, 250) + sscanf("%d [ %d - %d ]");
//   строки, где sscanf вернул не 3, пропускаются; from/to — u16 (младшие 16 бит), проверяется from <= to.
// Уровень 2: сравнивать тройки (id, from, to) с массивом, который строит этот код (место хранения — ❓, найти в харнессе).

import { ByteReader, parseStrict } from '../reader.ts';
import { INT, lineError, readRsa4096, textLines, type TextFile } from './rsa4096.ts';

export interface TdAnimRow { id: number; from: number; to: number }
export interface TdAnim extends TextFile { rows: TdAnimRow[] }

const ROW = new RegExp(`^\\s*(${INT})\\s*\\[\\s*(${INT})\\s*-\\s*(${INT})\\s*\\]\\s*$`);

export function parseTdAnimText(data: Uint8Array): TdAnimRow[] {
  const rows: TdAnimRow[] = [];
  for (const l of textLines(data)) {
    if (!l.text.trim()) continue;
    const m = ROW.exec(l.text);
    if (!m) throw lineError(l, 'ожидалось «id [ from - to ]»');
    const row = { id: Number(m[1]), from: Number(m[2]), to: Number(m[3]) };
    if (row.from > row.to) throw lineError(l, 'from > to');
    rows.push(row);
  }
  return rows;
}

export function readTdAnim(r: ByteReader): TdAnim {
  const t = readRsa4096(r);
  return { ...t, rows: parseTdAnimText(t.data) };
}
export function parseTdAnim(bytes: Uint8Array): TdAnim { return parseStrict(bytes, readTdAnim, 'tdanim'); }
