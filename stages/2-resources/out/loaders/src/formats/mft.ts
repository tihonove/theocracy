// Шрифт MVOS (.mft). Разобрано по файлам (📖/❓ — не сверено с кодом libmvos, уровень 2 впереди).
//
//   0x000  "MVOSFONT"
//   0x008  u32 версия: 1 — одна палитра, 2 — несколько палитр (MultiPalette)
//   0x00C  256 записей по 8 байт: u32 смещение пикселей (от начала блока пикселей), u16 ширина, u16 высота
//   0x80C  пиксели: глифы подряд, по строкам, байт на пиксель (индекс палитры), ширина*высота байт
//          (глифы с шириной или высотой 0 пикселей не имеют; их смещение может быть любым и не используется)
//   конец  v1: палитра 256 × RGB (768 байт);
//          v2: u32 число палитр N, затем N × 768 байт.
// Индекс 0 — прозрачный (в палитре он ярко-зелёный 0,255,0 — цветовой ключ ❓).
// У глифов слева столбец отступа (пустой), так нарисовано, не ошибка.
// Старый разбор из port/ читал таблицу с 0x10 как (ширина, высота, смещение) — это сдвиг на 4 байта:
// «смещение» там на самом деле принадлежит следующему коду.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export interface MftGlyph {
  code: number;          // код символа (однобайтовая кодировка, латиница 0xC0–0xFF в европейских шрифтах)
  width: number;
  height: number;
  offset: number;        // смещение в блоке пикселей
  pixels: Uint8Array;    // width*height индексов палитры по строкам (подмассив файла, без копии)
}

export interface Mft {
  version: number;
  glyphs: (MftGlyph | null)[]; // ровно 256, null — пустой код
  palettes: Uint8Array[];      // по 768 байт RGB; у v1 одна
}

const TABLE = 0x0c;
const PIXELS = 0x80c;
const PAL = 768;

export function readMft(r: ByteReader): Mft {
  r.expectMagic('MVOSFONT');
  const version = r.u32();
  if (version !== 1 && version !== 2) throw new FormatError(`unknown version ${version}`, 8);

  const entries: { offset: number; width: number; height: number }[] = [];
  r.seek(TABLE);
  for (let c = 0; c < 256; c++) entries.push({ offset: r.u32(), width: r.u16(), height: r.u16() });

  // Блок пикселей — от 0x80C до конца последнего глифа; глифы идут подряд без зазоров.
  let end = 0;
  for (const e of entries) if (e.width && e.height) end = Math.max(end, e.offset + e.width * e.height);
  if (PIXELS + end > r.length) throw new FormatError(`glyph pixels run past the end of the file (${PIXELS + end})`);

  const glyphs = entries.map((e, code): MftGlyph | null => {
    if (!e.width || !e.height) return null;
    const pixels = r.bytesAt(PIXELS + e.offset, e.width * e.height);
    return { code, ...e, pixels };
  });

  r.seek(PIXELS + end);
  let count = 1;
  if (version === 2) count = r.u32();
  if (r.remaining !== count * PAL)
    throw new FormatError(`${r.remaining} bytes after the glyphs, expected ${count} palettes × ${PAL}`, r.pos);
  const palettes: Uint8Array[] = [];
  for (let i = 0; i < count; i++) palettes.push(r.take(PAL));
  r.expectEnd();
  return { version, glyphs, palettes };
}

/** Разобрать .mft; бросает FormatError, если формат не тот или хоть один байт не учтён. */
export function parseMft(bytes: Uint8Array): Mft {
  return parseStrict(bytes, readMft, '.mft');
}
