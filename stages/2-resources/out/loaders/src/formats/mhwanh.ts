// Картинка mhwanh (формат RAW программы Image Alchemy): `.raw`, `.pic`, `.pal`. Числа заголовка — big-endian.
//
//   0x00  "mhwanh"                                         📖 сигнатура (libmvos, строка 0x9be81, 8 байт "mhwanh\0\4")
//   0x06  u16 версия = 4                                   📖 входит в 8-байтовую сигнатуру, другой нет
//   0x08  u16 ширина                                       📖
//   0x0A  u16 высота                                       📖
//   0x0C  u16 число цветов палитры N (0 → картинка 24 бит)  📖 sRawPicHeader::GetNofColors
//   0x0E  u16 hdpi, 0x10 u16 vdpi                          ❓ по формату Alchemy; игрой не читаются. Видели 0/11/47/72/96/100/102/200/300/1200
//   0x12  u16 гамма                                        ❓ по Alchemy; 0 почти везде, 2568 у 31 файла с мусором
//   0x14  12 байт резерв                                   ❓ нули; у 31 файла (8/mitem.raw, spell/*.raw) — мусор памяти
//                                                             конвертера (похоже на указатели 0x0809xxxx/0xbfffxxxx), игрой не читается
//   0x20  палитра N × RGB (по байту на канал, 0..255)       📖
//   ...   пиксели: N>0 — ширина×высота байт (индексы палитры) по строкам сверху вниз;
//                  N=0 — ширина×высота×3 байт RGB (в data/ таких нет)               📖
// Размер файла обязан быть ровно 32 + 3N + пиксели (иначе FormatError).
//
// Родные загрузчики (libmvos.so.0.9; сверено с принятой `code-map.md` (тег s1-1-code-map)):
//   - cData_Bitmap::Load()       `Load__12cData_Bitmap`      0x4d070 — картинка в cBitmap (строки дополняются нулями
//     до шага строки битмапа), палитра N×3 байт — в cData_Palette (поле 0x48);
//   - cData_AnimBitmap::Load()   `Load__16cData_AnimBitmap`  0x4e280 — та же картинка как cAnimBitmap из одного кадра
//     (тип 2 = 8 бит), кадр {0,0,ширина,высота}, смещение 0; N=0 → RGB565 (тип 6).
//   Обе функции понимают ещё сигнатуру "MVOSPIC\0" (u32 BE ширина/высота) — в данных её нет.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export interface Mhwanh {
  version: number;
  width: number;
  height: number;
  colors: number;            // N; 0 — картинка RGB 24 бит
  hdpi: number;              // ❓
  vdpi: number;              // ❓
  gamma: number;             // ❓
  reserved: Uint8Array;      // 12 байт ❓ (обычно нули)
  palette: Uint8Array;       // N×3 RGB
  /** N>0: ширина×высота индексов палитры; N=0: ширина×высота×3 RGB. Подмассив файла, без копии. */
  pixels: Uint8Array;
}

export const MHWANH_MAGIC = 'mhwanh';

export function readMhwanh(r: ByteReader): Mhwanh {
  r.expectMagic(MHWANH_MAGIC);
  const version = r.u16be();
  if (version !== 4) throw new FormatError(`mhwanh: version ${version}, expected 4`, 6);
  const width = r.u16be(), height = r.u16be(), colors = r.u16be();
  const hdpi = r.u16be(), vdpi = r.u16be(), gamma = r.u16be();
  const reserved = r.take(12);
  const pix = width * height * (colors ? 1 : 3);
  const need = 32 + colors * 3 + pix;
  if (r.length !== need)
    throw new FormatError(`mhwanh: size ${r.length}, the header says ${need} (${width}×${height}, ${colors} colours)`);
  const palette = r.take(colors * 3);
  const pixels = r.take(pix);
  r.expectEnd();
  return { version, width, height, colors, hdpi, vdpi, gamma, reserved, palette, pixels };
}

/** Разобрать .raw/.pic/.pal; бросает FormatError, если формат не тот или хоть один байт не учтён. */
export function parseMhwanh(bytes: Uint8Array): Mhwanh {
  return parseStrict(bytes, readMhwanh, 'mhwanh');
}
