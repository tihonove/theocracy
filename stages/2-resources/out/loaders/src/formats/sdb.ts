// .sdb (data/locale/<язык>.sdb): база строк локализации. Разобрано по коду libmvos (📖), проверено на всех 7 файлах.
//
//   0x00  u32 count                         число записей
//   далее count записей подряд:
//         u8  keyLen
//         keyLen байт  ключ, каждый байт XOR 0x2A
//         u8  flags                         бит 0 — «значение — имя файла» (cLocaleEntry::IsFileName = flags & 1)
//         u32 textLen
//         textLen байт текст, каждый байт XOR 0x2A
//   конец файла ровно после последней записи.
//
// Родной загрузчик (libmvos.so.0.9):
//   cLocaleDataBase::Load(const char*, bool)  Load__15cLocaleDataBasePCcb   0x5f720 — cFile::Load всего файла → Read
//   cLocaleDataBase::Read(PTR)                Read__15cLocaleDataBaseG3PTR  0x5f8b0 — 1) считает размер; 2) буфер (this+0x98)
//       = подряд «ключ\0текст\0» (расшифровано), у текста хвостовые ' ' и '\t' заменены на \0; 3) каждой
//       зарегистрированной cLocaleEntry с совпавшим ключом (strcmp) ставит указатель на текст (+0x10) и flags (+0x14).
//   Вызов из игры: theocracy.real, «data/locale/%s.sdb» (язык из mvos.cfg [game] language).
// Уровень 2: побайтно сравнить буфер this+0x98 cLocaleDataBase с `nativeBuffer(sdb)`; размер — сумма (keyLen+1+textLen+1).
// ❓ Кодовая страница текста — однобайтовая (cp1250/latin1); последняя запись «law_id» — похоже, ключ/серийник.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export const SDB_XOR = 0x2a;

export interface SdbEntry {
  key: string;
  flags: number;          // бит 0 — имя файла
  isFileName: boolean;
  text: string;           // как в файле (latin1), с хвостовыми пробелами
  offset: number;         // смещение записи в файле
}
export interface Sdb { count: number; entries: SdbEntry[] }

function xorStr(b: Uint8Array): string {
  let s = '';
  for (const c of b) s += String.fromCharCode(c ^ SDB_XOR);
  return s;
}

export function readSdb(r: ByteReader): Sdb {
  const count = r.u32();
  // Сходимость: каждая запись не короче 6 байт.
  if (count * 6 > r.remaining) throw new FormatError(`count=${count} does not fit in the file`, 0);
  const entries: SdbEntry[] = [];
  for (let i = 0; i < count; i++) {
    const offset = r.pos;
    const key = xorStr(r.take(r.u8()));
    const flags = r.u8();
    if (flags & ~1) throw new FormatError(`record ${i} “${key}”: unknown flags ${flags}`, offset);
    const len = r.u32();
    if (len > r.remaining) throw new FormatError(`record ${i} “${key}”: text length ${len} exceeds the remaining ${r.remaining}`, offset);
    const text = xorStr(r.take(len));
    if (text.includes('\0')) throw new FormatError(`record ${i} “${key}”: \\0 inside the text`, offset);
    entries.push({ key, flags, isFileName: (flags & 1) === 1, text, offset });
  }
  r.expectEnd();
  return { count, entries };
}

export function parseSdb(bytes: Uint8Array): Sdb { return parseStrict(bytes, readSdb, '.sdb'); }

/** Буфер, который строит cLocaleDataBase::Read (this+0x98): «ключ\0текст\0»…, хвостовые пробелы/табы текста → \0. */
export function sdbNativeBuffer(sdb: Sdb): Uint8Array {
  let n = 0;
  for (const e of sdb.entries) n += e.key.length + 1 + e.text.length + 1;
  const out = new Uint8Array(n);
  let p = 0;
  for (const e of sdb.entries) {
    for (const c of e.key) out[p++] = c.charCodeAt(0);
    out[p++] = 0;
    const t0 = p;
    for (const c of e.text) out[p++] = c.charCodeAt(0);
    out[p++] = 0;
    for (let q = p - 2; q >= t0 && (out[q] === 0x20 || out[q] === 0x09); q--) out[q] = 0;
  }
  return out;
}

/** Текст по ключу, как его видит игра (без хвостовых пробелов/табов). */
export function sdbText(sdb: Sdb, key: string): string | undefined {
  const e = sdb.entries.find(x => x.key === key);
  return e?.text.replace(/[ \t]+$/, '');
}
