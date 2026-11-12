// Иконка Windows (.ico): `data/theocracy.ico` — значок окна Windows-версии. Linux-версия файл не открывает
// (в бинарниках нет строки ".ico" ❓), для Prophecy не нужен; загрузчик — для полноты описи. Little-endian.
//
//   ICONDIR:   u16 0, u16 тип (1 — иконка), u16 число картинок k
//   k × ICONDIRENTRY (16 байт): u8 w, u8 h (0 = 256), u8 цветов, u8 0, u16 плоскостей, u16 бит, u32 размер, u32 смещение
//   картинка:  BITMAPINFOHEADER (40 байт: размер 40, w, 2h, плоскостей 1, бит, сжатие 0, размер пикселей, dpi×2,
//              цветов, важных цветов), палитра (для ≤8 бит: цветов × BGRA), XOR-пиксели (строки снизу вверх,
//              выравнивание до 4 байт), AND-маска 1 бит (так же).
// Поддерживается то, что нужно для этого файла и типичных иконок: 1/4/8/24/32 бит без сжатия (PNG внутри — FormatError).

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export interface IcoImage {
  width: number;
  height: number;
  bitCount: number;
  /** width×height×4 RGBA, строки сверху вниз; альфа из AND-маски (или из альфа-канала 32 бит). */
  rgba: Uint8Array;
  dirEntry: { colors: number; planes: number; bitCount: number };
  header: { sizeImage: number; xPelsPerMeter: number; yPelsPerMeter: number; clrUsed: number; clrImportant: number };
}

export interface Ico { images: IcoImage[] }

const stride = (w: number, bits: number) => (((w * bits + 31) >>> 5) << 2);

export function readIco(r: ByteReader): Ico {
  r.zeros(2);
  const type = r.u16();
  if (type !== 1) throw new FormatError(`ico: тип ${type}, ожидался 1`, 2);
  const k = r.u16();
  const dir = [];
  for (let i = 0; i < k; i++) {
    const w = r.u8() || 256, h = r.u8() || 256, colors = r.u8();
    r.zeros(1);
    dir.push({ w, h, colors, planes: r.u16(), bitCount: r.u16(), size: r.u32(), offset: r.u32() });
  }
  const images: IcoImage[] = [];
  for (const e of dir) {
    if (e.offset + e.size > r.length) throw new FormatError('ico: картинка за концом файла', e.offset);
    r.seek(e.offset);
    if (r.u32() !== 40) throw new FormatError('ico: ожидался BITMAPINFOHEADER (40 байт)', e.offset);
    const width = r.i32(), h2 = r.i32(), planes = r.u16(), bits = r.u16(), comp = r.u32();
    const sizeImage = r.u32(), xPelsPerMeter = r.i32(), yPelsPerMeter = r.i32(), clrUsed = r.u32(), clrImportant = r.u32();
    const height = h2 / 2;
    if (width !== e.w || height !== e.h || planes !== 1 || comp !== 0)
      throw new FormatError(`ico: заголовок картинки не сходится с каталогом (${width}×${height}, плоскостей ${planes}, сжатие ${comp})`, e.offset);
    const nPal = bits <= 8 ? (clrUsed || 1 << bits) : 0;
    const pal = r.take(nPal * 4);
    const xs = stride(width, bits), as = stride(width, 1);
    const xor = r.take(xs * height);
    const and = r.take(as * height);
    if (r.pos - e.offset !== e.size) throw new FormatError(`ico: размер картинки ${e.size}, по заголовку ${r.pos - e.offset}`, e.offset);
    const rgba = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      const src = (height - 1 - y) * xs, msk = (height - 1 - y) * as;
      for (let x = 0; x < width; x++) {
        let b = 0, g = 0, rr = 0, a = 255;
        if (bits === 24 || bits === 32) {
          const p = src + x * (bits / 8);
          b = xor[p]; g = xor[p + 1]; rr = xor[p + 2];
          if (bits === 32) a = xor[p + 3];
        } else if (bits === 1 || bits === 4 || bits === 8) {
          const bitPos = x * bits;
          const byte = xor[src + (bitPos >>> 3)];
          const idx = (byte >>> (8 - bits - (bitPos & 7))) & ((1 << bits) - 1);
          b = pal[idx * 4]; g = pal[idx * 4 + 1]; rr = pal[idx * 4 + 2];
        } else throw new FormatError(`ico: ${bits} бит не поддерживается`, e.offset);
        if (bits !== 32 && (and[msk + (x >>> 3)] >>> (7 - (x & 7))) & 1) a = 0;
        const o = (y * width + x) * 4;
        rgba[o] = rr; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a;
      }
    }
    images.push({ width, height, bitCount: bits, rgba, dirEntry: { colors: e.colors, planes: e.planes, bitCount: e.bitCount },
      header: { sizeImage, xPelsPerMeter, yPelsPerMeter, clrUsed, clrImportant } });
  }
  return { images };
}

export function parseIco(bytes: Uint8Array): Ico {
  return parseStrict(bytes, readIco, '.ico');
}
