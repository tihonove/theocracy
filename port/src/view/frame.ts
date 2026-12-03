// Кадровый буфер 800×600 и блиттеры — как cGD_LFB16 оригинала (libmvos.so.0.9). Чистый код: браузер и node.
//
// Формат пикселя — RGB565 (u16), как экран эталона: игра пишет пиксели в RGB565 (этап 0, README), палитра 8-битных
// картинок переводится в 16 бит отбрасыванием младших бит: r>>3<<11 | g>>2<<5 | b>>3 📖✅ (cVVC::SetPalette 0x877c0,
// cGD_LFB16::Fill_I 0x6b4b0; этап 2, formats.md «Экран»). На canvas / в PNG — обратное расширение как в кадрах
// эталона: 5 бит v → ⌊v·255/31⌋, 6 бит → ⌊v·255/63⌋ ✅ (этап 2, screen.ts), поэтому кадр порта и кадр эталона
// сравниваются попиксельно.
//
// Режимы вывода 8-битного источника (индекс → u16 по палитре; индекс 0 — «пусто» везде, кроме copy):
//   copy — PutBitmap_I (0x65c80): все пиксели, в т. ч. индекс 0 (фоны: menubg.raw, s1.raw) ✅ кадр меню;
//   key  — PutBitmapAMask_I (0x68160), PutAnimBitmap_I (0x68820), LFB16_PutBitmap8C1_AMask (0x5cbb0): индекс 0 прозрачный ✅;
//   add  — LFB16_PutBitmap8Add (0x5ca60), LFB16_PutBitmap8C1_Add (0x5cda0): сумма по каналам с насыщением (31/63/31) 📖 (Д-35);
//   sub  — LFB16_PutBitmap8Sub (0x5caf0): разность «экран − источник» по каналам, не меньше 0 📖;
//   alfa — LFB16_PutBitmap8Alfa (0x5c9e0), LFB16_PutBitmap8AlfaC1_AMask (0x5cc80): (экран + источник) >> 1 по каналам 📖.
// Сжатие C1 (SPN, SPR\0 с битом 0) загрузчик этапа 2 уже распаковал в индексы (0 — прозрачный, сверено с выводом
// блиттера LFB16_PutBitmap8C1_AMask), поэтому C1-варианты = обычные варианты на распакованных пикселях.

export const SCREEN_W = 800; // число: экран игры 800×600 (cVVC::OpenDisplay в cApplication::Start 0x8144650)
export const SCREEN_H = 600; // число: то же

export interface Rect { x: number; y: number; w: number; h: number }

export interface Frame {
  readonly width: number;
  readonly height: number;
  /** RGB565, строки сверху вниз. */
  readonly px: Uint16Array;
}

export type BlitMode = 'copy' | 'key' | 'add' | 'sub' | 'alfa';

/** Индексная картинка: mhwanh, кадр спрайта, глиф шрифта (у всех — width/height/pixels). */
export interface Indexed { width: number; height: number; pixels: Uint8Array }

export function createFrame(width = SCREEN_W, height = SCREEN_H): Frame {
  return { width, height, px: new Uint16Array(width * height) };
}

export function rgb565(r: number, g: number, b: number): number {
  return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3); // число: RGB888 → 565 (cVVC::SetPalette)
}

/** Палитра RGB (n×3) → u16 на 256 индексов (за палитрой — 0). */
export function palette565(rgb: Uint8Array): Uint16Array {
  const out = new Uint16Array(256); // число: индексов 8 бит
  const n = Math.min(256, Math.floor(rgb.length / 3)); // число: то же; 3 байта на цвет
  for (let i = 0; i < n; i++) out[i] = rgb565(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]); // число: RGB — 3 байта на цвет
  return out;
}

export const fullRect = (f: Frame): Rect => ({ x: 0, y: 0, w: f.width, h: f.height });

export function intersect(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) };
}

export const inRect = (r: Rect, x: number, y: number): boolean => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

// ---------------------------------------------------------------- смешивание u16 (565)
const R = (c: number) => c >> 11; // число: поле R в 565
const G = (c: number) => (c >> 5) & 0x3f; // число: поле G в 565
const B = (c: number) => c & 0x1f; // число: поле B в 565
const pack = (r: number, g: number, b: number) => (r << 11) | (g << 5) | b; // число: 565
const R_MAX = 0x1f, G_MAX = 0x3f; // число: насыщение 5/6 бит (LFB16_PutBitmap8Add)

export function blendAdd(dst: number, src: number): number {
  return pack(Math.min(R_MAX, R(dst) + R(src)), Math.min(G_MAX, G(dst) + G(src)), Math.min(R_MAX, B(dst) + B(src)));
}
export function blendSub(dst: number, src: number): number {
  return pack(Math.max(0, R(dst) - R(src)), Math.max(0, G(dst) - G(src)), Math.max(0, B(dst) - B(src)));
}
export function blendAlfa(dst: number, src: number): number {
  return pack((R(dst) + R(src)) >> 1, (G(dst) + G(src)) >> 1, (B(dst) + B(src)) >> 1);
}

function put(px: Uint16Array, i: number, c: number, mode: BlitMode): void {
  switch (mode) {
    case 'copy': case 'key': px[i] = c; break;
    case 'add': px[i] = blendAdd(px[i], c); break;
    case 'sub': px[i] = blendSub(px[i], c); break;
    case 'alfa': px[i] = blendAlfa(px[i], c); break;
  }
}

/**
 * Вывести индексную картинку в (x, y) с отсечением по `clip` (по умолчанию — весь кадр).
 * Отсечение — как в cVOAButton::Paint / cScrollTextVO::vslot1: прямоугольник вывода ∩ clip.
 */
export function blit(f: Frame, src: Indexed, x: number, y: number, pal: Uint16Array, mode: BlitMode = 'key', clip: Rect = fullRect(f)): void {
  const r = intersect(intersect({ x, y, w: src.width, h: src.height }, clip), fullRect(f));
  if (mode === 'key' || mode === 'copy') { // быстрый путь (этап 25, темп): без вызова put на пиксель — результат тот же
    const px = f.px, sp = src.pixels, key = mode === 'key';
    for (let yy = r.y; yy < r.y + r.h; yy++) {
      const so = (yy - y) * src.width - x, d = yy * f.width;
      for (let xx = r.x; xx < r.x + r.w; xx++) {
        const k = sp[so + xx];
        if (k !== 0 || !key) px[d + xx] = pal[k];
      }
    }
    return;
  }
  for (let yy = r.y; yy < r.y + r.h; yy++) {
    const so = (yy - y) * src.width - x, d = yy * f.width;
    for (let xx = r.x; xx < r.x + r.w; xx++) {
      const k = src.pixels[so + xx];
      if (k === 0) continue;
      put(f.px, d + xx, pal[k], mode);
    }
  }
}

/** Вывести 16-битный кадр (cBitmap формата экрана) с ключом 0 — PutBitmapAMask_I для 16 бит (текст cScrollTextVO). */
export function blit16(f: Frame, src: Frame, x: number, y: number, clip: Rect = fullRect(f), sx = 0, sy = 0): void {
  const r = intersect(intersect({ x, y, w: src.width - sx, h: src.height - sy }, clip), fullRect(f));
  for (let yy = r.y; yy < r.y + r.h; yy++) {
    const so = (yy - y + sy) * src.width + sx - x, d = yy * f.width;
    for (let xx = r.x; xx < r.x + r.w; xx++) {
      const c = src.px[so + xx];
      if (c !== 0) f.px[d + xx] = c;
    }
  }
}

/** Заливка цветом 565 (Fill_I 0x6b4b0; FillAdd/FillSub/FillAlfa — режимы смешивания). */
export function fill(f: Frame, c: number, rect: Rect = fullRect(f), mode: BlitMode = 'copy'): void {
  const r = intersect(rect, fullRect(f));
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) put(f.px, y * f.width + x, c, mode);
}

// ---------------------------------------------------------------- вывод
/** 565 → RGBA как в кадрах эталона: ⌊v·255/31⌋, ⌊v·255/63⌋ (таблица на 65536 значений, u32 little-endian ABGR). */
let lut: Uint32Array | undefined;
/** Таблица 565 → RGBA (u32 little-endian ABGR), одна на всё: frameToRgba и вывод строк страницы (app/present.ts). */
export function lut565(): Uint32Array {
  if (lut) return lut;
  lut = new Uint32Array(0x10000); // число: все значения u16
  for (let c = 0; c < 0x10000; c++) { // число: то же
    const r = Math.floor(R(c) * 255 / R_MAX), g = Math.floor(G(c) * 255 / G_MAX), b = Math.floor(B(c) * 255 / R_MAX); // число: 8 бит на канал
    lut[c] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; // число: RGBA в памяти (little-endian)
  }
  return lut;
}

/** Кадр → RGBA (для canvas putImageData одним вызовом и для PNG). `out` — переиспользуемый буфер. */
export function frameToRgba(f: Frame, out = new Uint8ClampedArray(f.width * f.height * 4)): Uint8ClampedArray { // число: 4 байта RGBA
  const t = lut565(), o32 = new Uint32Array(out.buffer, out.byteOffset, f.width * f.height);
  for (let i = 0; i < f.px.length; i++) o32[i] = t[f.px[i]];
  return out;
}

/** Сколько пикселей кадра совпало с RGBA-картинкой эталона (в области `area`, по умолчанию — вся). */
export function compareRgba(f: Frame, ref: { width: number; height: number; rgba: Uint8Array | Uint8ClampedArray }, area: Rect = fullRect(f),
  skip?: (x: number, y: number) => boolean): { total: number; matched: number; firstDiff?: { x: number; y: number } } {
  const rgba = frameToRgba(f);
  const r = intersect(area, fullRect(f));
  let total = 0, matched = 0, firstDiff: { x: number; y: number } | undefined;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    if (skip?.(x, y)) continue;
    const i = (y * f.width + x) * 4, j = (y * ref.width + x) * 4; // число: RGBA
    total++;
    if (rgba[i] === ref.rgba[j] && rgba[i + 1] === ref.rgba[j + 1] && rgba[i + 2] === ref.rgba[j + 2]) matched++; // число: каналы RGBA
    else firstDiff ??= { x, y };
  }
  return { total, matched, firstDiff };
}
