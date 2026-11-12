// Приведение к экрану эталона и сверка с кадром (уровень 4). Чистый код, без DOM/fs.
//
// Экран игры — 16 бит RGB565 📖 (libmvos: палитра → 16 бит в блиттерах LFB16 и cVVC::SetPalette:
// r>>3 <<11 | g>>2 <<5 | b>>3 — отбрасывание младших бит, без округления). Кадр эталона (этап 0) — PNG RGB888,
// где каждый канал расширен обратно: 5 бит v → ⌊v·255/31⌋, 6 бит v → ⌊v·255/63⌋ ✅ (по значениям в кадрах; не (v<<3)|(v>>2)).

import type { Rgba } from './render.ts';

export const q5 = (c: number): number => Math.floor((c >> 3) * 255 / 31);
export const q6 = (c: number): number => Math.floor((c >> 2) * 255 / 63);

/** RGBA → то же, но каждый непрозрачный пиксель приведён к RGB565 и расширен, как в кадре эталона. */
export function toScreen565(img: Rgba): Rgba {
  const rgba = new Uint8Array(img.rgba);
  for (let i = 0; i < rgba.length; i += 4) {
    if (!rgba[i + 3]) continue;
    rgba[i] = q5(rgba[i]); rgba[i + 1] = q6(rgba[i + 1]); rgba[i + 2] = q5(rgba[i + 2]); rgba[i + 3] = 255;
  }
  return { width: img.width, height: img.height, rgba };
}

export interface Compare {
  total: number;      // непрозрачных пикселей ресурса внутри кадра
  matched: number;    // из них совпали точно
  outside: number;    // непрозрачных пикселей за краем кадра (не сравниваются)
  firstDiff?: { x: number; y: number; want: [number, number, number]; got: [number, number, number] };
}

/** Сравнить непрозрачные пиксели `img` (уже приведённого к экрану) с кадром `frame` в точке (x, y). */
export function compareAt(frame: Rgba, img: Rgba, x: number, y: number, mask?: (ix: number, iy: number) => boolean): Compare {
  const r: Compare = { total: 0, matched: 0, outside: 0 };
  for (let iy = 0; iy < img.height; iy++) for (let ix = 0; ix < img.width; ix++) {
    const s = (iy * img.width + ix) * 4;
    if (!img.rgba[s + 3] || (mask && !mask(ix, iy))) continue;
    const fx = x + ix, fy = y + iy;
    if (fx < 0 || fy < 0 || fx >= frame.width || fy >= frame.height) { r.outside++; continue; }
    const d = (fy * frame.width + fx) * 4;
    r.total++;
    if (frame.rgba[d] === img.rgba[s] && frame.rgba[d + 1] === img.rgba[s + 1] && frame.rgba[d + 2] === img.rgba[s + 2]) r.matched++;
    else if (!r.firstDiff) r.firstDiff = { x: fx, y: fy, want: [img.rgba[s], img.rgba[s + 1], img.rgba[s + 2]], got: [frame.rgba[d], frame.rgba[d + 1], frame.rgba[d + 2]] };
  }
  return r;
}

/** Карта различий: совпавшие пиксели — тусклый кадр, несовпавшие — красные, не сравнивавшиеся — как есть. */
export function diffImage(frame: Rgba, img: Rgba, x: number, y: number, mask?: (ix: number, iy: number) => boolean): Rgba {
  const out = new Uint8Array(img.width * img.height * 4);
  for (let iy = 0; iy < img.height; iy++) for (let ix = 0; ix < img.width; ix++) {
    const s = (iy * img.width + ix) * 4, fx = x + ix, fy = y + iy;
    const inside = fx >= 0 && fy >= 0 && fx < frame.width && fy < frame.height;
    const d = (fy * frame.width + fx) * 4;
    out[s + 3] = 255;
    if (!inside) continue;
    const fr = frame.rgba[d], fg = frame.rgba[d + 1], fb = frame.rgba[d + 2];
    if (!img.rgba[s + 3] || (mask && !mask(ix, iy))) { out[s] = fr >> 2; out[s + 1] = fg >> 2; out[s + 2] = (fb >> 2) + 40; continue; }
    const same = fr === img.rgba[s] && fg === img.rgba[s + 1] && fb === img.rgba[s + 2];
    if (same) { out[s] = out[s + 1] = out[s + 2] = 64 + ((fr + fg + fb) / 6 | 0); }
    else { out[s] = 255; out[s + 1] = 0; out[s + 2] = 0; }
  }
  return { width: img.width, height: img.height, rgba: out };
}

/** Вырезать прямоугольник из картинки (за краем — прозрачный). */
export function crop(img: Rgba, x: number, y: number, w: number, h: number): Rgba {
  const out = new Uint8Array(w * h * 4);
  for (let iy = 0; iy < h; iy++) for (let ix = 0; ix < w; ix++) {
    const sx = x + ix, sy = y + iy;
    if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue;
    out.set(img.rgba.subarray((sy * img.width + sx) * 4, (sy * img.width + sx) * 4 + 4), (iy * w + ix) * 4);
  }
  return { width: w, height: h, rgba: out };
}

/** Склейка картинок в ряд с промежутком (фон тёмно-серый) — «ресурс | кадр | разница». */
export function hstack(imgs: Rgba[], gap = 8): Rgba {
  const width = imgs.reduce((s, i) => s + i.width, 0) + gap * (imgs.length - 1), height = Math.max(...imgs.map(i => i.height));
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 48; rgba[i * 4 + 3] = 255; }
  let ox = 0;
  for (const im of imgs) {
    for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
      const s = (y * im.width + x) * 4; if (!im.rgba[s + 3]) continue;
      rgba.set(im.rgba.subarray(s, s + 3), ((y * width) + ox + x) * 4);
    }
    ox += im.width + gap;
  }
  return { width, height, rgba };
}

/**
 * Поиск мест, где непрозрачные пиксели `img` совпадают с кадром лучше всего (для подбора позиции; в тестах позиция фиксирована).
 * Перебор всех сдвигов, при которых ресурс хотя бы наполовину на кадре; ранний выход по порогу.
 */
export function findBest(frame: Rgba, img: Rgba, minRatio = 0.5, limit = 5): { x: number; y: number; matched: number; total: number }[] {
  const pts: number[] = [];
  for (let i = 0; i < img.width * img.height; i++) if (img.rgba[i * 4 + 3]) pts.push(i);
  // выборка для быстрого отсева
  const step = Math.max(1, Math.floor(pts.length / 200)), sample = pts.filter((_, k) => k % step === 0);
  const res: { x: number; y: number; matched: number; total: number }[] = [];
  for (let y = -img.height + 1; y < frame.height; y++) for (let x = -img.width + 1; x < frame.width; x++) {
    let m = 0, t = 0;
    for (const i of sample) {
      const ix = i % img.width, iy = (i / img.width) | 0, fx = x + ix, fy = y + iy;
      if (fx < 0 || fy < 0 || fx >= frame.width || fy >= frame.height) continue;
      t++; const d = (fy * frame.width + fx) * 4, s = i * 4;
      if (frame.rgba[d] === img.rgba[s] && frame.rgba[d + 1] === img.rgba[s + 1] && frame.rgba[d + 2] === img.rgba[s + 2]) m++;
    }
    if (t < sample.length / 2 || m < t * minRatio) continue;
    const c = compareAt(frame, img, x, y);
    res.push({ x, y, matched: c.matched, total: c.total });
  }
  return res.sort((a, b) => b.matched / b.total - a.matched / a.total || b.matched - a.matched).slice(0, limit);
}
