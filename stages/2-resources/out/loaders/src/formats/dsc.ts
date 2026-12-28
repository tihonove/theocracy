// .dsc (data/descr/…): описания племён. Контейнер RSA4096. Два вида:
//
// 1) descr/tribe/tribeN.dsc — параметры ИИ племени N. Строки «#…» — комментарии (по-венгерски), значения — строки «-число»
//    (знак «-» — маркер строки-значения, не минус: sscanf("-%d")). Ровно 27 значений в фиксированном порядке (имена — по комментариям).
//    Родной загрузчик (theocracy.real, 📖): у 0x805062b — sprintf("data/descr/tribe/tribe%d.dsc"), cTextFile::OpenR, CountLines,
//    ReadLine + sscanf("-%d") по порядку; касты — через cCasteCounter::AddCaste («Unknown caste» → Fatal).
// 2) descr/forms/tribeN.dsc — формации: «>номер», 11 строк по 11 символов (O — пусто, 0 — вожак, 1–9 — солдаты по приоритету), «<».
//    Путь строит 0x80610e0, разбирает cBattleFormations 0x8054bb0 (✅ уровень 2, харнесс): в объекте формация id — 121 байт
//    по столбцам (символ k строки r → this[id·121 + k·11 + r]). В Prophecy не открывается.
// Уровень 2 (tribe): сравнивать 27 чисел с полями объекта племени (места — ❓, найти в харнессе по функции у 0x805062b).

import { ByteReader, FormatError, parseStrict } from '../reader.ts';
import { INT, lineError, readRsa4096, textLines, type TextFile } from './rsa4096.ts';

/** Имена 27 значений descr/tribe по комментариям файла (перевод с венгерского ❓). */
export const TRIBE_FIELDS = [
  'capitalProvince',          // «Fovaros»: индекс центральной провинции, 255 — нет
  'armySunPriest', 'armyMoonPriest', 'armyStarsPriest', 'armyNaturePriest', 'armySoulPriest',
  'armySwordsman', 'armySpearman', 'armyArcher', 'armyDragonKiller', 'armyMasterOfJaguars', 'armyJaguar',
  'armySpy', 'armyHorseman', 'armyMusketeer', 'armyCortes', 'armyCannon', 'armyCatholicPriest', // веса каст в армии
  'capitalDefenders',         // численность армии, защищающей столицу
  'defenceFalloffDays',       // за сколько дней пути армия провинции падает до нуля
  'armyGrowth',               // из скольких человек за день появляется новый
  'armyQuality',              // качество армии
  'workersPercent',           // доля мест под рабочих, %
  'slavesPercent',            // доля мест под рабов, %
  'diplomacyTactic',          // 1 — воюет со всеми, 2 — мир, 3 — расширение (война с одним)
  'peacePricePerProvince',    // jewel за мир, на провинцию
  'alliancePricePerProvince', // jewel за союз, на провинцию
] as const;
export type TribeField = typeof TRIBE_FIELDS[number];

export interface DscTribe extends TextFile {
  kind: 'tribe';
  values: Record<TribeField, number>;
  comments: number;   // строк-комментариев «#…»
  blank: number;      // пустых строк
}
export interface Formation { id: number; line: number; grid: string[] } // 11 строк × 11 символов
export interface DscForms extends TextFile { kind: 'forms'; formations: Formation[]; comments: number; blank: number }
export type Dsc = DscTribe | DscForms;

const VALUE = new RegExp(`^-(${INT})\\s*$`);

export function parseDscTribeText(data: Uint8Array): Omit<DscTribe, keyof TextFile | 'kind'> {
  const vals: number[] = []; let comments = 0, blank = 0;
  for (const l of textLines(data)) {
    if (l.text.startsWith('#')) { comments++; continue; }
    if (!l.text.trim()) { blank++; continue; }
    const m = VALUE.exec(l.text);
    if (!m) throw lineError(l, 'expected “-number” or “#comment”');
    vals.push(Number(m[1]));
  }
  if (vals.length !== TRIBE_FIELDS.length) throw new FormatError(`${vals.length} values, expected ${TRIBE_FIELDS.length}`);
  const values = Object.fromEntries(TRIBE_FIELDS.map((k, i) => [k, vals[i]])) as Record<TribeField, number>;
  return { values, comments, blank };
}

const GRID = /^[O0-9]{11}\s*$/;
/** Формации: «>номер», 11 строк по 11 символов, «<» — конец формации (так в комментарии файла и в данных). */
export function parseDscFormsText(data: Uint8Array): Omit<DscForms, keyof TextFile | 'kind'> {
  const formations: Formation[] = []; let comments = 0, blank = 0;
  let cur: Formation | null = null;
  for (const l of textLines(data)) {
    if (cur) {
      if (cur.grid.length < 11) {
        if (!GRID.test(l.text)) throw lineError(l, 'expected a formation line of 11 characters O/0–9');
        cur.grid.push(l.text.slice(0, 11));
      } else {
        if (l.text.trim() !== '<') throw lineError(l, 'expected the end of the formation “<”');
        cur = null;
      }
      continue;
    }
    if (l.text.startsWith('#')) { comments++; continue; }
    if (!l.text.trim()) { blank++; continue; }
    const m = new RegExp(`^>(${INT})\\s*$`).exec(l.text);
    if (!m) throw lineError(l, 'expected “>number”, “#comment” or an empty line');
    cur = { id: Number(m[1]), line: l.n, grid: [] };
    formations.push(cur);
  }
  if (cur) throw new FormatError(`formation ${(cur as Formation).id} is not closed with “<”`);
  return { formations, comments, blank };
}

export function readDscTribe(r: ByteReader): DscTribe {
  const t = readRsa4096(r);
  return { ...t, kind: 'tribe', ...parseDscTribeText(t.data) };
}
export function readDscForms(r: ByteReader): DscForms {
  const t = readRsa4096(r);
  return { ...t, kind: 'forms', ...parseDscFormsText(t.data) };
}
/** Вид по содержимому: строки-значения «-N» есть только в descr/tribe (forms/tribe0.dsc — одни комментарии). */
export function readDsc(r: ByteReader): Dsc {
  return textLines(readRsa4096(new ByteReader(r.bytes)).data).some(l => VALUE.test(l.text)) ? readDscTribe(r) : readDscForms(r);
}
export function parseDsc(bytes: Uint8Array): Dsc { return parseStrict(bytes, readDsc, '.dsc'); }
