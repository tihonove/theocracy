// Только node: PNG → RGBA (8 бит на канал, RGB/RGBA/серый/палитра, без чересстрочности). Для кадров эталона (RGB 8 бит).
// Без зависимостей: zlib из node.

import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import type { Rgba } from '../render.ts';

export function decodePng(bytes: Uint8Array): Rgba {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((b, i) => bytes[i] === b)) throw new Error('не PNG');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8, width = 0, height = 0, depth = 0, ctype = 0, interlace = 0;
  let plte: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (p < bytes.length) {
    const len = v.getUint32(p), type = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    const data = bytes.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { width = v.getUint32(p + 8); height = v.getUint32(p + 12); depth = data[8]; ctype = data[9]; interlace = data[12]; }
    else if (type === 'PLTE') plte = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || interlace) throw new Error(`PNG: поддерживается только 8 бит без чересстрочности (depth ${depth}, interlace ${interlace})`);
  const bpp = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[ctype];
  if (!bpp) throw new Error(`PNG: тип цвета ${ctype}`);
  const total = idat.reduce((s, c) => s + c.length, 0), z = new Uint8Array(total);
  let o = 0; for (const c of idat) { z.set(c, o); o += c.length; }
  const raw = inflateSync(z);
  const stride = width * bpp, img = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? img[dst + x - bpp] : 0, b = y ? img[dst - stride + x] : 0, c = x >= bpp && y ? img[dst - stride + x - bpp] : 0;
      let val = raw[src + x];
      if (f === 1) val += a; else if (f === 2) val += b; else if (f === 3) val += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); val += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      img[dst + x] = val & 255;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * bpp, d = i * 4;
    if (ctype === 2 || ctype === 6) { rgba[d] = img[s]; rgba[d + 1] = img[s + 1]; rgba[d + 2] = img[s + 2]; rgba[d + 3] = ctype === 6 ? img[s + 3] : 255; }
    else if (ctype === 3) { const k = img[s] * 3; rgba[d] = plte![k]; rgba[d + 1] = plte![k + 1]; rgba[d + 2] = plte![k + 2]; rgba[d + 3] = 255; }
    else { rgba[d] = rgba[d + 1] = rgba[d + 2] = img[s]; rgba[d + 3] = ctype === 4 ? img[s + 1] : 255; }
  }
  return { width, height, rgba };
}

export function readPng(path: string): Rgba {
  const b = readFileSync(path);
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}
