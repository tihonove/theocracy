// Только node (тесты, скрипты): кадр 565 → PNG (RGB, без зависимостей; zlib из node) и PNG → RGBA.
// Расширение каналов — как в кадрах эталона (frameToRgba), поэтому PNG порта сравним с PNG эталона.

import { deflateSync } from 'node:zlib';
import { frameToRgba, type Frame } from '../frame.ts';

const CRC = (() => {
  const t = new Uint32Array(256); // число: таблица CRC32
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } // число: CRC32 (PNG)
  return t;
})();
function crc32(b: Uint8Array): number { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; } // число: CRC32

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length); // число: длина + тип + crc
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); // число: тип чанка
  out.set(data, 8); // число: данные после длины и типа
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length))); // число: то же
  return out;
}

export function framePng(f: Frame): Uint8Array {
  const rgba = frameToRgba(f), w = f.width, h = f.height;
  const raw = new Uint8Array((w * 3 + 1) * h); // число: RGB + байт фильтра
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 4, d = y * (w * 3 + 1) + 1 + x * 3; // число: RGBA → RGB
    raw[d] = rgba[s]; raw[d + 1] = rgba[s + 1]; raw[d + 2] = rgba[s + 2]; // число: каналы RGB
  }
  const ihdr = new Uint8Array(13); // число: IHDR
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w); v.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 2; // число: 8 бит, RGB
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))]; // число: сигнатура PNG
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
