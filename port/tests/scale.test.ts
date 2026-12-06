// Этап 55: вывод кадра — логика без DOM (src/app/scale.ts): выбор способа, физические размеры и привязка к сетке, эталон
// способов area / nearest (им e2e сверяет WebGL, tests/e2e/scale-*.spec.ts).
import { describe, expect, it } from 'vitest';
import { areaWeights, deviceRect, deviceSize, isScaleMethod, isSoftwareRenderer, scaleMethodOf, scalePath, scaleRef, screenRendering } from '../src/app/scale.ts';
import { SCALE, SCALE_METHODS } from '../src/app/web-mode.ts';

describe('способ: адрес, хранилище, по умолчанию', () => {
  it('по умолчанию — SCALE.method (area); все способы подписаны', () => {
    expect(SCALE.method).toBe('area');
    expect(scaleMethodOf('', null)).toBe('area');
    expect(Object.keys(SCALE.labels).sort()).toEqual([...SCALE_METHODS].sort());
  });
  it('сохранённое — если это способ; мусор — по умолчанию', () => {
    expect(scaleMethodOf('', 'bicubic')).toBe('bicubic');
    expect(scaleMethodOf('?mute', 'pixelated')).toBe('pixelated');
    for (const bad of ['', 'Area', 'чепуха', '{"m":1}', 'toString', '__proto__']) expect(scaleMethodOf('', bad)).toBe('area');
    expect(scaleMethodOf('', 'нет', 'nearest')).toBe('nearest');
  });
  it('?scale= перекрывает сохранённое; неизвестный — как без него', () => {
    expect(scaleMethodOf('?web&scale=nearest', 'bicubic')).toBe('nearest');
    expect(scaleMethodOf('?scale=bilinear', null)).toBe('bilinear');
    expect(scaleMethodOf('?scale=lanczos', 'bicubic')).toBe('bicubic');
    expect(scaleMethodOf('?scale', null)).toBe('area');
  });
  it('isScaleMethod', () => {
    expect(SCALE_METHODS.every(isScaleMethod)).toBe(true);
    expect([null, undefined, 3, 'x'].some(isScaleMethod)).toBe(false);
  });
});

describe('путь вывода и image-rendering #screen', () => {
  it('pixelated — всегда прежний вывод; остальные — WebGL, без него запасной путь', () => {
    expect(scalePath('pixelated', true)).toBe('pixelated');
    expect(scalePath('pixelated', false)).toBe('pixelated');
    for (const m of ['area', 'bilinear', 'bicubic', 'nearest'] as const) {
      expect(scalePath(m, true)).toBe('webgl');
      expect(scalePath(m, false)).toBe('fallback');
    }
  });
  it('запасной путь: сглаживание браузера (auto), кроме ближайшего соседа; иначе pixelated', () => {
    expect(screenRendering('area', 'fallback')).toBe('auto');
    expect(screenRendering('bicubic', 'fallback')).toBe('auto');
    expect(screenRendering('nearest', 'fallback')).toBe('pixelated');
    expect(screenRendering('pixelated', 'pixelated')).toBe('pixelated');
    expect(screenRendering('area', 'webgl')).toBe('pixelated');
  });
});

describe('программный WebGL — запасной путь', () => {
  it('SwiftShader, llvmpipe, WARP — программные; видеокарты — нет', () => {
    for (const r of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)',
      'Mesa softpipe', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', 'Google SwiftShader'])
      expect(isSoftwareRenderer(r), r).toBe(true);
    for (const r of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Apple M1', 'Mesa Intel(R) UHD Graphics 620 (KBL GT2)',
      'AMD Radeon RX 6800 (radeonsi, navi21, LLVM 15.0.7, DRM 3.49)', 'WebKit WebGL', ''])
      expect(isSoftwareRenderer(r), r).toBe(false);
  });
});

describe('физические пиксели', () => {
  it('размер буфера: от наблюдателя, иначе round(css · dpr)', () => {
    expect(deviceSize(1280, 720, 1.25, { w: 1600, h: 900 })).toEqual({ w: 1600, h: 900 });
    expect(deviceSize(1279, 719, 1.25, null)).toEqual({ w: 1599, h: 899 }); // число: 1598,75 → 1599; 898,75 → 899
    expect(deviceSize(1280, 720, 1.5, { w: 0, h: 0 })).toEqual({ w: 1920, h: 1080 }); // число: пустой ответ — расчёт
    expect(deviceSize(1280.4, 720, 1.25, { w: 1601, h: 900 })).toEqual({ w: 1601, h: 900 }); // число: снап блока — в пределах пикселя
    expect(deviceSize(1280, 720, 2, { w: 1280, h: 720 })).toEqual({ w: 2560, h: 1440 }); // число: эмуляция dpr (CSS-размер) — расчёт
  });
  it('место кадра: края — к границе физических пикселей (1920×1080 окно, W 1066, k 1,8: x 0,6 → 1; ширина 1918,8 → 1919)', () => {
    expect(deviceRect({ x: 0.6, y: 0, w: 1918.8, h: 1080 }, 1)).toEqual({ x0: 1, y0: 0, x1: 1919, y1: 1080 });
    expect(deviceRect({ x: 0.4, y: 0, w: 1279.2, h: 720 }, 1.5)).toEqual({ x0: 1, y0: 0, x1: 1919, y1: 1080 });
    expect(deviceRect({ x: 0, y: 0, w: 800, h: 600 }, 2)).toEqual({ x0: 0, y0: 0, x1: 1600, y1: 1200 }); // число: k 1 · dpr 2
  });
});

describe('эталон: усреднение по площади', () => {
  it('веса по оси: сумма 1; при целом s — один тексель', () => {
    for (const s of [1, 1.2, 1.5, 1.8, 2.4, 3]) for (let p = 0; p < 30; p++) {
      const { w } = areaWeights(p, s, 100);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      if (Number.isInteger(s)) { expect(w.length).toBe(1); expect(w[0]).toBeCloseTo(1, 12); } // число: точность
    }
    const a1 = areaWeights(1, 1.5, 10); expect(a1.i0).toBe(0); expect(a1.w.map(v => +v.toFixed(12))).toEqual([0.5, 0.5]); // число: пиксель [1, 2) → тексели [0,67; 1,33); точность
    const a2 = areaWeights(2, 1.5, 10); expect(a2.i0).toBe(1); expect(a2.w.map(v => +v.toFixed(12))).toEqual([1]); // число: [1,33; 2) — внутри текселя 1; точность
  });

  const src = (w: number, h: number) => { // шахматка 1×1 + цветной градиент — видна любая ошибка выборки
    const d = new Uint8Array(w * h * 4); // число: RGBA
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4; // число: RGBA
      d[o] = (x + y) % 2 ? 255 : 0; d[o + 1] = (x * 37) & 255; d[o + 2] = (y * 53) & 255; d[o + 3] = 255; // число: узор
    }
    return d;
  };

  it('целый масштаб: area = nearest = увеличение ближайшим соседом, кадр в rect, вне — чёрный', () => {
    const s = src(5, 4), rect = { x0: 1, y0: 2, x1: 11, y1: 10 }; // число: k 2, сдвиг (1, 2)
    const a = scaleRef('area', s, 5, 4, rect, 12, 11), n = scaleRef('nearest', s, 5, 4, rect, 12, 11); // число: буфер больше rect
    expect(a).toEqual(n);
    for (let y = 0; y < 11; y++) for (let x = 0; x < 12; x++) {
      const o = (y * 12 + x) * 4, inside = x >= 1 && x < 11 && y >= 2 && y < 10; // число: RGBA, rect
      const q = inside ? ((((y - 2) >> 1) * 5) + ((x - 1) >> 1)) * 4 : -1; // число: k 2
      expect([...a.subarray(o, o + 4)]).toEqual(inside ? [...s.subarray(q, q + 4)] : [0, 0, 0, 255]); // число: чёрный
    }
  });

  it('k 1,5: пиксель на границе текселей — среднее двух (шахматка → 127,5 ± округление), внутри — сам тексель', () => {
    const s = src(4, 4), out = scaleRef('area', s, 4, 4, { x0: 0, y0: 0, x1: 6, y1: 6 }, 6, 6); // число: k 1,5
    const red = (x: number, y: number) => out[(y * 6 + x) * 4]; // число: RGBA
    const half = (v: number) => expect(Math.abs(v - 127.5)).toBeLessThanOrEqual(0.5); // число: (0 + 255) / 2
    expect(red(0, 0)).toBe(0); // тексель (0, 0)
    expect(red(2, 0)).toBe(255); // число: пиксель [1,33; 2) — тексель 1
    half(red(1, 0)); // половина 0 и половина 255
    half(red(1, 1)); // четыре четверти — 2·0 + 2·255
    half(red(1, 2)); // то же по y
  });

  it('среднее по кадру сохраняется (площадь), при любом k', () => {
    const s = src(10, 6);
    const mean = (d: Uint8Array, c: number) => { let t = 0; for (let i = c; i < d.length; i += 4) t += d[i]; return t / (d.length / 4); }; // число: RGBA
    for (const k of [1.2, 1.5, 1.8, 2.4]) {
      const w = Math.round(10 * k), h = Math.round(6 * k); // число: кадр 10×6
      const out = scaleRef('area', s, 10, 6, { x0: 0, y0: 0, x1: w, y1: h }, w, h);
      for (const c of [0, 1, 2]) expect(Math.abs(mean(out, c) - mean(s, c))).toBeLessThan(1.5); // число: каналы; округление
    }
  });
});
