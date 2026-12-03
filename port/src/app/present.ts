// Вывод кадра на canvas страницы (этап 53, кусок 6, кр. 10 — stages/53-wide-screen/out/perf.md): перевод 565 → RGBA только
// изменившихся пикселей за один проход вместе со сравнением с показанным кадром (до куска 6: проход «тот же кадр?», затем
// перевод всего кадра и копия показанного), и полоса строк, которую стоит отдать putImageData (dirty-rect). Картинка та же:
// буфер RGBA всегда равен frameToRgba(показанного кадра) — тест wide-present.test.ts.
// Пиксели — по два в слове u32 (little-endian, как frameToRgba: пиксель 2k — младшая половина слова k); число пикселей кадра
// чётное (высота 600).

import { frameToRgba, lut565, type Frame } from '../view/index.ts';

/** Показанный кадр: копия пикселей и RGBA (буфер ImageData) того же размера. */
export interface Shown { px: Uint32Array; rgba: Uint32Array }

/** Строки [y0, y1), в которых что-то сменилось. */
export interface DirtyRows { y0: number; y1: number }

/**
 * Привести `sh` к кадру `f`: слово пикселей сменилось — запомнить его и перевести оба пикселя таблицей; вернуть полосу строк
 * от первой до последней сменившейся (null — кадр тот же, выводить нечего). Размер `sh` — размер `f` (иначе — новый Shown).
 */
export function presentDiff(f: Frame, sh: Shown): DirtyRows | null {
  const t = lut565(), n = f.px.length >> 1, cur = new Uint32Array(f.px.buffer, f.px.byteOffset, n), was = sh.px, out = sh.rgba;
  let lo = -1, hi = -1;
  for (let k = 0; k < n; k++) {
    const v = cur[k];
    if (v === was[k]) continue;
    was[k] = v;
    out[2 * k] = t[v & 0xffff]; // число: младший пиксель слова
    out[2 * k + 1] = t[v >>> 16]; // число: старший пиксель слова
    if (lo < 0) lo = k;
    hi = k;
  }
  if (lo < 0) return null;
  return { y0: Math.floor(2 * lo / f.width), y1: Math.floor((2 * hi + 1) / f.width) + 1 }; // число: пиксели 2k, 2k + 1 слова
}

/** Новый показанный кадр размера `f` поверх буфера RGBA `rgba` (ImageData.data): весь кадр переведён, вывести целиком. */
export function presentFirst(f: Frame, rgba: Uint8ClampedArray<ArrayBuffer>): Shown {
  frameToRgba(f, rgba);
  const sh: Shown = { px: new Uint32Array(f.px.length >> 1), rgba: new Uint32Array(rgba.buffer, rgba.byteOffset, f.px.length) };
  new Uint16Array(sh.px.buffer).set(f.px);
  return sh;
}
