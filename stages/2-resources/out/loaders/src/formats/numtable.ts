// Таблицы целых чисел по строкам: .man (data/…/mancfg/*.man, RSA4096 — расстановка/состав отрядов сценариев и миссий)
// и открытые hero.cfg, mitem.cfg (числовые таблицы героев и магических предметов).
// Ни один из этих файлов в Prophecy не открывается (prophecy-files.txt); родной загрузчик не разбирался:
//   .man — читается кодом сценариев/миссий (❓); hero.cfg/mitem.cfg — ❓ (строк с этими именами в theocracy.real нет —
//   похоже, не используются вовсе).
// Смысл столбцов ❓: .man — «каста тип x y число» (❓ напр. «26 2 444 444 150»), hero.cfg — 8 чисел, mitem.cfg — 5–6 чисел.

import { ByteReader, parseStrict } from '../reader.ts';
import { INT, lineError, readTextFile, textLines, type TextFile } from './rsa4096.ts';

export interface NumTable extends TextFile { rows: number[][]; blank: number }

const ROW = new RegExp(`^\\s*${INT}(\\s+${INT})*\\s*$`);

export function parseNumTableText(data: Uint8Array): Omit<NumTable, keyof TextFile> {
  const rows: number[][] = []; let blank = 0;
  for (const l of textLines(data)) {
    if (!l.text.trim()) { blank++; continue; }
    if (!ROW.test(l.text)) throw lineError(l, 'ожидались целые числа через пробел');
    rows.push(l.text.trim().split(/\s+/).map(Number));
  }
  return { rows, blank };
}

export function readNumTable(r: ByteReader): NumTable {
  const t = readTextFile(r);
  return { ...t, ...parseNumTableText(t.data) };
}
export function parseNumTable(bytes: Uint8Array): NumTable { return parseStrict(bytes, readNumTable, 'таблица чисел'); }
