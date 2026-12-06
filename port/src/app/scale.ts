// Этап 55: вывод кадра на страницу — логика без DOM (выбор способа, физические размеры, привязка к сетке, эталон способов на
// TS для сверки с WebGL). Числа и способ по умолчанию — web-mode.ts (SCALE); WebGL и DOM — present.ts.
//
// Холст вывода #out лежит поверх #game (обёртка кадра, во всю ширину окна или во весь экран) и имеет буфер в физических
// пикселях экрана. Кадр W×600 рисуется в прямоугольник rect (физ. пикс. от левого верхнего угла #out) — место #screen,
// привязанное к сетке физических пикселей (округление краёв): композитор второй раз не растягивает, при целом k·dpr
// картинка пиксель в пиксель. Сдвиг против #screen (цель мыши) — меньше половины физического пикселя.
import { SCALE, SCALE_METHODS, type ScaleMethod } from './web-mode.ts';

/** Как выводится кадр: WebGL (#out), запасной путь (нет WebGL — #screen со сглаживанием браузера), прежний pixelated. */
export type ScalePath = 'webgl' | 'fallback' | 'pixelated';

export const isScaleMethod = (s: unknown): s is ScaleMethod => typeof s === 'string' && (SCALE_METHODS as readonly string[]).includes(s);

/** Способ: `?scale=` адреса (если это способ), иначе сохранённый, иначе по умолчанию (мусор в хранилище — по умолчанию). */
export function scaleMethodOf(search: string, stored: string | null, def: ScaleMethod = SCALE.method): ScaleMethod {
  const q = new URLSearchParams(search).get(SCALE.param);
  if (isScaleMethod(q)) return q;
  return isScaleMethod(stored) ? stored : def;
}

/** Программный WebGL (рендерер на процессоре): SwiftShader (Chromium без GPU, headless), llvmpipe / softpipe (Mesa), WARP
 *  (Microsoft Basic Render Driver). */
export const isSoftwareRenderer = (name: string): boolean => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);

/** Путь вывода по способу и наличию WebGL. */
export function scalePath(m: ScaleMethod, gl: boolean): ScalePath {
  if (m === 'pixelated') return 'pixelated';
  return gl ? 'webgl' : 'fallback';
}

/** image-rendering у #screen: виден он только без WebGL — ближайший сосед и «как раньше» — pixelated, остальные — сглаживание
 *  браузера (auto). При пути webgl #screen закрыт #out — значение то же, что у pixelated (не мешает). */
export const screenRendering = (m: ScaleMethod, path: ScalePath): 'pixelated' | 'auto' =>
  path === 'fallback' && m !== 'nearest' ? 'auto' : 'pixelated';

/** Прямоугольник в физических пикселях: [x0, x1) × [y0, y1). */
export interface DevRect { x0: number; y0: number; x1: number; y1: number }

/** Размер буфера #out: физический размер блока (ResizeObserver, devicePixelContentBoxSize), иначе round(css · dpr). Ответ
 *  наблюдателя, который расходится с css · dpr больше чем на пиксель, не берётся: headless Chromium при эмуляции
 *  deviceScaleFactor отдаёт в devicePixelContentBoxSize CSS-размер (проверено, Playwright 1.65). */
export function deviceSize(cssW: number, cssH: number, dpr: number, dev?: { w: number; h: number } | null): { w: number; h: number } {
  if (dev && dev.w > 0 && dev.h > 0 && Math.abs(dev.w - cssW * dpr) <= 1 && Math.abs(dev.h - cssH * dpr) <= 1) return { w: dev.w, h: dev.h };
  return { w: Math.max(0, Math.round(cssW * dpr)), h: Math.max(0, Math.round(cssH * dpr)) };
}

/** Место кадра в буфере #out (физ. пикс.): CSS-прямоугольник #screen относительно #out (x, y, w, h) · dpr, края — к ближайшей
 *  границе физических пикселей. */
export function deviceRect(r: { x: number; y: number; w: number; h: number }, dpr: number): DevRect {
  return { x0: Math.round(r.x * dpr), y0: Math.round(r.y * dpr), x1: Math.round((r.x + r.w) * dpr), y1: Math.round((r.y + r.h) * dpr) };
}

/** Веса текселей [i0, i0 + n) для пикселя экрана [p, p + 1) по одной оси при масштабе s (физ. пикс. на тексель; p — от края
 *  кадра): доля площади пикселя над каждым текселем (усреднение по площади; сумма 1). */
export function areaWeights(p: number, s: number, size: number): { i0: number; w: number[] } {
  const a = p / s, b = (p + 1) / s;
  const i0 = Math.max(0, Math.floor(a)), i1 = Math.min(size - 1, Math.ceil(b) - 1);
  const w: number[] = [];
  for (let i = i0; i <= i1; i++) w.push((Math.min(b, i + 1) - Math.max(a, i)) * s);
  return { i0, w };
}

/**
 * Эталон способов на TS (сверка WebGL в e2e, юнит-тесты): кадр src (RGBA sw × sh) → буфер ow × oh (RGBA), кадр — в rect,
 * вне его чёрный. area — усреднение по площади пикселя экрана (точно; шейдер — то же через линейную выборку при s ≥ 1);
 * nearest — тексель под центром пикселя. Смешение — в значениях sRGB, без перевода в линейный свет (как браузер и монитор).
 */
export function scaleRef(m: 'area' | 'nearest', src: Uint8Array | Uint8ClampedArray, sw: number, sh: number, rect: DevRect, ow: number, oh: number): Uint8Array {
  const out = new Uint8Array(ow * oh * 4); // число: RGBA
  const sx = (rect.x1 - rect.x0) / sw, sy = (rect.y1 - rect.y0) / sh;
  const ax = Array.from({ length: ow }, (_, x) => areaWeights(x - rect.x0, sx, sw));
  for (let y = 0; y < oh; y++) {
    const ay = areaWeights(y - rect.y0, sy, sh);
    for (let x = 0; x < ow; x++) {
      const o = (y * ow + x) * 4; // число: RGBA
      out[o + 3] = 255; // число: непрозрачный
      if (x < rect.x0 || x >= rect.x1 || y < rect.y0 || y >= rect.y1) continue;
      if (m === 'nearest') {
        const i = Math.min(sw - 1, Math.floor((x - rect.x0 + 0.5) / sx)), j = Math.min(sh - 1, Math.floor((y - rect.y0 + 0.5) / sy)); // число: центр пикселя
        const q = (j * sw + i) * 4; // число: RGBA
        out[o] = src[q]; out[o + 1] = src[q + 1]; out[o + 2] = src[q + 2]; // число: каналы RGBA
        continue;
      }
      const wx = ax[x];
      let r = 0, g = 0, b = 0;
      ay.w.forEach((vy, dj) => wx.w.forEach((vx, di) => {
        const q = ((ay.i0 + dj) * sw + wx.i0 + di) * 4, v = vx * vy; // число: RGBA
        r += src[q] * v; g += src[q + 1] * v; b += src[q + 2] * v; // число: каналы RGBA
      }));
      out[o] = Math.round(r); out[o + 1] = Math.round(g); out[o + 2] = Math.round(b); // число: каналы RGBA
    }
  }
  return out;
}
