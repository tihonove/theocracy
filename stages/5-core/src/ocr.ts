// Чтение чисел с кадра эталона шрифтами игры — без догадок: глиф засчитывается, только если ВСЕ его непрозрачные
// пиксели совпали с кадром точно (сравнение в RGB565 — так пишет игра; кадр эталона = RGB565 → RGB888, этап 0).
// Шрифты — data/fonts/*.mft (загрузчик mft этапа 2), все палитры. Ищем только цифры и '/'.
//   node --import ./register.mjs ocr.ts <кадр.png> [x0,y0,x1,y1]   → строки «x y текст»
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { parseMft } from '@loaders/formats/mft.ts';

export interface Image { w: number; h: number; px: Uint16Array } // RGB565

/** PNG 8 бит RGB/RGBA без чересстрочности (так пишет эталон). */
export function readPng(path: string): Image {
  const b = readFileSync(path);
  let p = 8, w = 0, h = 0, ct = 0;
  const idat: Buffer[] = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12]) throw new Error('PNG: нужен 8 бит без interlace'); }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 0;
  if (!bpp) throw new Error(`PNG: тип цвета ${ct}`);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp;
  const out = new Uint8Array(w * h * bpp);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, up = y ? out[dst - stride + x] : 0, c = x >= bpp && y ? out[dst - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      out[dst + x] = v & 255;
    }
  }
  const px = new Uint16Array(w * h);
  for (let i = 0; i < w * h; i++) px[i] = rgb565(out[i * bpp], out[i * bpp + 1], out[i * bpp + 2]);
  return { w, h, px };
}
const rgb565 = (r: number, g: number, b: number) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);

interface Glyph { ch: string; font: string; w: number; h: number; pts: { dx: number; dy: number; c: number }[] }

/** Глифы цифр и '/' всех шрифтов и палитр. */
export function loadGlyphs(fontsDir: string): Glyph[] {
  const out: Glyph[] = [];
  for (const f of ['small_black', 'small_red', 'small_1pix', 'big_black', 'big_white', 'big_1pix', 'menu', 'play']) {
    let m; try { m = parseMft(new Uint8Array(readFileSync(join(fontsDir, f + '.mft')))); } catch { continue; }
    m.palettes.forEach((pal, pi) => {
      for (const ch of '0123456789/') {
        const g = m.glyphs[ch.charCodeAt(0)];
        if (!g) continue;
        const pts: Glyph['pts'] = [];
        for (let i = 0; i < g.width * g.height; i++) {
          const k = g.pixels[i];
          if (k) pts.push({ dx: i % g.width, dy: Math.floor(i / g.width), c: rgb565(pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2]) });
        }
        if (pts.length >= 4) out.push({ ch, font: `${f}#${pi}`, w: g.width, h: g.height, pts });
      }
    });
  }
  return out;
}

export interface Hit { x: number; y: number; ch: string; font: string; w: number; n: number }

/** Все точные вхождения глифов в области; при наложении остаётся глиф с большим числом пикселей. */
export function findGlyphs(img: Image, glyphs: Glyph[], box = [0, 0, img.w, img.h]): Hit[] {
  const [x0, y0, x1, y1] = box, hits: Hit[] = [];
  for (const g of glyphs) {
    const p0 = g.pts[0];
    for (let y = y0; y + g.h <= y1; y++) for (let x = x0; x + g.w <= x1; x++) {
      if (img.px[(y + p0.dy) * img.w + x + p0.dx] !== p0.c) continue;
      let ok = true;
      for (const p of g.pts) if (img.px[(y + p.dy) * img.w + x + p.dx] !== p.c) { ok = false; break; }
      if (ok) hits.push({ x, y, ch: g.ch, font: g.font, w: g.w, n: g.pts.length });
    }
  }
  hits.sort((a, b) => b.n - a.n);
  const kept: Hit[] = [];
  for (const h of hits) {
    if (kept.some(k => Math.abs(k.y - h.y) < 6 && h.x < k.x + k.w - 1 && k.x < h.x + h.w - 1)) continue;
    kept.push(h);
  }
  return kept;
}

export interface Text { x: number; y: number; text: string }

/** Хиты → строки: одна базовая линия (y ±1), соседние глифы не дальше 3 пикселей. */
export function readTexts(img: Image, glyphs: Glyph[], box?: number[]): Text[] {
  const hs = findGlyphs(img, glyphs, box).sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Hit[][] = [];
  for (const h of hs) {
    const r = rows.find(r => Math.abs(r[0].y - h.y) <= 1);
    if (r) r.push(h); else rows.push([h]);
  }
  const out: Text[] = [];
  for (const r of rows) {
    r.sort((a, b) => a.x - b.x);
    let cur: Hit[] = [];
    const flush = () => { if (cur.length) out.push({ x: cur[0].x, y: cur[0].y, text: cur.map(c => c.ch).join('') }); cur = []; };
    for (const h of r) {
      const last = cur.at(-1);
      if (last && h.x - (last.x + last.w) > 3) flush();
      cur.push(h);
    }
    flush();
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fonts = join(process.env.HOME!, 'workspace/theocracy/work/0-oracle/install/data/fonts');
  const img = readPng(process.argv[2]);
  const box = process.argv[3]?.split(',').map(Number);
  for (const t of readTexts(img, loadGlyphs(fonts), box)) console.log(t.x, t.y, t.text);
}
