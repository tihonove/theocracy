// Текстовый файл MVOS: открытый текст или контейнер «RSA4096» (шифр XOR двумя ключами по позиции).
// Это НЕ RSA: просто XOR. Разобрано по коду libmvos.so (📖), проверено на всех ~4400 файлах data/ (уровень 1).
//
//   0x00  "RSA4096"                    7 байт, сигнатура (cTextFile::ID @ libmvos 0x9e274)
//   0x07  тело: N байт шифротекста      plain[i] = cipher[i] ^ K1[i % 13] ^ K2[i % 17], i — от начала тела
//         K1 = "theocracy sux"     (cTextFile::Encode1 @ 0x9e27c, 13 байт)
//         K2 = "mutant technology" (cTextFile::Encode2 @ 0x9e28a, 17 байт)
// Без сигнатуры: cTextFile::OpenR печатает «Unknown textfile format!» и вызывает Fatal (✅ уровень 2: харнесс на hero.cfg,
// mitem.cfg — игра падает). Открытый текст движок читает только через cFile (mvos.cfg — libmvos 0x94640); readTextFile
// принимает открытый текст для удобства (hero.cfg, mitem.cfg, mvos.cfg), игра такой файл через cTextFile не прочтёт.
//
// Родной код (libmvos.so.0.9, gcc 2.95):
//   cTextFile::OpenR(bool)         OpenR__9cTextFileb        0x54f70 — читает 7 байт, сравнивает с ID; флаг «шифр» (+0x20)
//   cTextFile::SeekB(long)         SeekB__9cTextFilel        0x54e40 — позиция тела p → индексы ключей p%13 (+0x18), p%17 (+0x1c)
//   cTextFile::Read(void*,ulong)   Read__9cTextFilePvUl      0x54eb0 — весь файл: OpenR + чтение + XOR; возвращает длину тела
//   cTextFile::ReadChar(char&)     ReadChar__9cTextFileRc    0x54d90 — по байту (тот же XOR)
//   cTextFile::ReadLine(char*,int) ReadLine__9cTextFilePci   0x55070 — строка до '\n'; все '\r' выбрасываются; буфер n-1 байт
// Уровень 2 ✅ (out/level2.md): `TextFile.data` побайтно = буфер cTextFile::Read у всех 186 зашифрованных файлов Prophecy
// (+ 63 .man/.dsc форм); строки `gameLines` = CountLines + ReadLine игры.
//
// Наблюдения (❓): у части файлов help/texts/french, mission/text/{french,magyar} тело после расшифровки снова
// начинается с «RSA4096» (двойное шифрование) — игра такие файлы расшифровывает один раз, т. е. показала бы мусор;
// для Prophecy такие файлы не открываются. Флаг `nested`.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export const RSA_MAGIC = 'RSA4096';
export const RSA_KEY1 = 'theocracy sux';
export const RSA_KEY2 = 'mutant technology';
const K1 = Uint8Array.from(RSA_KEY1, c => c.charCodeAt(0));
const K2 = Uint8Array.from(RSA_KEY2, c => c.charCodeAt(0));

/** XOR тела (симметричен: шифрует и расшифровывает). `pos` — позиция в теле (как cTextFile::SeekB). */
export function rsaXor(body: Uint8Array, pos = 0): Uint8Array {
  const out = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) out[i] = body[i] ^ K1[(pos + i) % 13] ^ K2[(pos + i) % 17];
  return out;
}

export interface TextFile {
  encrypted: boolean;   // была ли сигнатура RSA4096
  data: Uint8Array;     // открытое содержимое (= буфер cTextFile::Read)
  nested: boolean;      // ❓ после расшифровки снова «RSA4096» (двойное шифрование)
}

export function isRsa4096(bytes: Uint8Array): boolean {
  if (bytes.length < 7) return false;
  for (let i = 0; i < 7; i++) if (bytes[i] !== RSA_MAGIC.charCodeAt(i)) return false;
  return true;
}

/** Контейнер: сигнатура + тело (или открытый текст целиком). Каждый байт файла учтён. */
export function readTextFile(r: ByteReader): TextFile {
  if (isRsa4096(r.bytes)) {
    r.expectMagic(RSA_MAGIC);
    const data = rsaXor(r.take(r.remaining));
    return { encrypted: true, data, nested: isRsa4096(data) };
  }
  return { encrypted: false, data: r.take(r.remaining).slice(), nested: false };
}

/** Только зашифрованный контейнер (для .txt/.idx/.dsc/.man/.drn: открытый текст там — ошибка формата). */
export function readRsa4096(r: ByteReader): TextFile {
  if (!isRsa4096(r.bytes)) throw new FormatError('нет сигнатуры RSA4096', 0);
  return readTextFile(r);
}

export function parseRsa4096(bytes: Uint8Array): TextFile {
  return parseStrict(bytes, readRsa4096, 'RSA4096');
}
export function parseTextFile(bytes: Uint8Array): TextFile {
  return parseStrict(bytes, readTextFile, 'текст');
}

// ---------- Общие помощники для разбора содержимого (чистые, без ByteReader) ----------

/** Байты → строка, байт = символ (latin1). Кодовая страница игры — однобайтовая (❓ cp1250/latin1 для венгерского). */
export function latin1(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
}

export interface TextLine {
  n: number;        // номер строки с 1
  text: string;     // без '\n' и без всех '\r' (как cTextFile::ReadLine)
  start: number;    // смещение начала строки в data
  end: number;      // смещение после строки, включая '\n' (если есть)
  cr: number;       // сколько '\r' выброшено
  eol: boolean;     // строка закончилась '\n' (иначе — концом файла)
}

/** Разбить содержимое на строки как cTextFile::ReadLine: по '\n', '\r' выбрасываются. Пустой хвост после последнего '\n' — не строка. */
export function textLines(data: Uint8Array): TextLine[] {
  const out: TextLine[] = [];
  let start = 0;
  while (start < data.length) {
    let nl = data.indexOf(10, start);
    const eol = nl >= 0;
    if (!eol) nl = data.length;
    let text = '', cr = 0;
    for (let i = start; i < nl; i++) { if (data[i] === 13) cr++; else text += String.fromCharCode(data[i]); }
    out.push({ n: out.length + 1, text, start, end: eol ? nl + 1 : nl, cr, eol });
    start = eol ? nl + 1 : nl;
  }
  return out;
}

/**
 * Строки, которые видит игра при обычном чтении «n = CountLines; n раз ReadLine» (так читают tdanim, dsc, menu.cfg, rd.txt…).
 * ✅ уровень 2 (харнесс, все текстовые файлы Prophecy): cTextFile::CountLines (libmvos 0x55110) читает по символу, пока
 * не IsEnd, а IsEnd становится истиной только после неудачного чтения — неудачный ReadChar оставляет прежний символ.
 * Поэтому: файл кончается '\n' → строк на одну больше (последняя — пустая, ReadLine на конце файла даёт ""),
 * файл кончается не '\n' → последняя строка не считается и игрой не читается.
 */
export function gameLines(data: Uint8Array): string[] {
  const lines = textLines(data).map(l => l.text);
  const nl = data.reduce((s, b) => s + (b === 10 ? 1 : 0), 0);
  if (!data.length) return [];  // пустой файл — 0 строк (✅ scenario/scn8/mancfg/misi000.man)
  return data[data.length - 1] === 10 ? [...lines, ''] : lines.slice(0, nl);
}

/** Ошибка разбора содержимого с номером строки. */
export function lineError(l: TextLine, what: string): FormatError {
  return new FormatError(`строка ${l.n} ${JSON.stringify(l.text.slice(0, 60))}: ${what}`);
}

/** Целое как у sscanf %d / strtol (знак, цифры). */
export const INT = '[+-]?\\d+';
