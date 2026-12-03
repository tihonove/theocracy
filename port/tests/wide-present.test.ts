// Этап 53, кусок 6 (кр. 10, stages/53-wide-screen/out/perf.md): вывод кадра страницы (app/present.ts) — сравнение и перевод
// 565 → RGBA одним проходом, только сменившиеся пиксели, полоса строк для putImageData. Картинка обязана быть той же:
// буфер RGBA после каждого кадра = frameToRgba(кадра), полоса строк накрывает все изменения и не шире первой…последней
// сменившейся строки; тот же кадр — вывода нет.
import { describe, expect, it } from 'vitest';
import { presentDiff, presentFirst, type Shown } from '../src/app/present.ts';
import { createFrame, frameToRgba, lut565, type Frame } from '../src/view/index.ts';
import { AppSession } from '../src/app/session.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { keyCodeOf } from '../src/input/index.ts';

/** Детерминированный генератор (тест — не игра). */
function rng(seed: number): () => number { let s = seed >>> 0; return () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s >>> 16; }; } // число: LCG
const rgbaOf = (f: Frame) => frameToRgba(f);
/** Байтов буфера, не равных frameToRgba(f) (число, а не toEqual: diff больших массивов у vitest — минуты). */
const bad = (buf: Uint8ClampedArray, f: Frame): number => { const r = rgbaOf(f); let n = 0; for (let i = 0; i < r.length; i++) if (buf[i] !== r[i]) n++; return n + Math.abs(buf.length - r.length); };
const fresh = (w: number, h: number, r: () => number): Frame => { const f = createFrame(w, h); for (let i = 0; i < f.px.length; i++) f.px[i] = r(); return f; };
const start = (f: Frame): { sh: Shown; buf: Uint8ClampedArray<ArrayBuffer> } => { const buf = new Uint8ClampedArray(f.px.length * 4); return { sh: presentFirst(f, buf), buf }; }; // число: RGBA
/** Первая и последняя (+1) строки, где кадры различаются. */
function rows(a: Uint16Array, b: Uint16Array, w: number): { y0: number; y1: number } | null {
  let y0 = -1, y1 = -1;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { const y = Math.floor(i / w); if (y0 < 0) y0 = y; y1 = y + 1; }
  return y0 < 0 ? null : { y0, y1 };
}

describe('present.ts: перевод сменившихся пикселей = frameToRgba всего кадра', () => {
  it('первый кадр: RGBA = frameToRgba, копия пикселей — своя (правка кадра потом видна как изменение)', () => {
    const r = rng(1), f = fresh(12, 6, r); // число: малый кадр
    const { sh, buf } = start(f);
    expect(bad(buf, f)).toBe(0);
    expect(Array.from(new Uint16Array(sh.px.buffer))).toEqual(Array.from(f.px));
    f.px[5] ^= 1; // число: любой пиксель
    expect(presentDiff(f, sh)).toEqual({ y0: 0, y1: 1 });
    expect(bad(buf, f)).toBe(0);
  });

  it('тот же кадр — null, буфер не тронут', () => {
    const f = fresh(10, 4, rng(2)); // число: малый кадр
    const { sh, buf } = start(f);
    buf[0] = 7; // число: метка — перевод не должен её переписать
    expect(presentDiff(f, sh)).toBeNull();
    expect(buf[0]).toBe(7);
  });

  it('один пиксель: младшая и старшая половина слова, первый и последний пиксель кадра, конец строки', () => {
    const W = 10, H = 5; // число: малый кадр
    for (const i of [0, 1, 2, 3, W - 1, W, 2 * W + 5, W * H - 2, W * H - 1]) { // число: позиции пикселя
      const f = fresh(W, H, rng(3 + i)), { sh, buf } = start(f);
      const before = Uint16Array.from(f.px);
      f.px[i] = (f.px[i] + 0x1234) & 0xffff; // число: другой цвет
      const d = presentDiff(f, sh);
      expect(d, String(i)).toEqual(rows(before, f.px, W));
      expect(d, String(i)).toEqual({ y0: Math.floor(i / W), y1: Math.floor(i / W) + 1 });
      expect(bad(buf, f), String(i)).toBe(0);
      expect(presentDiff(f, sh), String(i)).toBeNull();
    }
  });

  it('случайные последовательности кадров (разные ширины): буфер = frameToRgba, полоса = первая…последняя сменившаяся строка', () => {
    const r = rng(42);
    for (const [W, H] of [[8, 6], [14, 9], [1066, 20]] as const) { // число: ширины кадра (чётная и нечётная половина слов) и высоты
      const f = fresh(W, H, r), { sh, buf } = start(f);
      for (let step = 0; step < 60; step++) { // число: кадров
        const before = Uint16Array.from(f.px);
        const n = r() % 6; // число: сколько пикселей сменить (0 — тот же кадр)
        for (let j = 0; j < n; j++) f.px[r() % f.px.length] = r();
        if (step % 10 === 9) for (let i = 0; i < f.px.length; i++) f.px[i] = r(); // число: изредка — весь кадр (прокрутка)
        expect(presentDiff(f, sh)).toEqual(rows(before, f.px, W));
        expect(bad(buf, f)).toBe(0);
      }
    }
  });

  it('таблица общая с frameToRgba (lut565 — тот же объект)', () => {
    expect(lut565()).toBe(lut565());
    const f = createFrame(2, 2); f.px.set([0, 0xffff, 0xf800, 0x07e0]); // число: чёрный, белый, красный, зелёный 565
    const { buf } = start(f);
    expect(Array.from(buf)).toEqual([0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 255, 0, 255, 0, 255]); // число: RGBA
  });
});

describe('present.ts на настоящих кадрах широкой провинции (прокрутка)', () => {
  it('W 1066: меню → провинция → прокрутка: после каждого кадра буфер = frameToRgba(render()), полоса — по изменениям', async () => {
    const app = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    app.resize(1066); // число: W окна 1920×1080
    let f = app.render();
    const { sh, buf } = start(f);
    let prev = Uint16Array.from(f.px);
    const check = () => {
      f = app.render();
      expect(f.width).toBe(1066); // число: W
      expect(presentDiff(f, sh)).toEqual(rows(prev, f.px, f.width));
      expect(bad(buf, f)).toBe(0);
      prev = Uint16Array.from(f.px);
    };
    const cx = centerShift(1066), b = app.lay.menu.buttons.find(x => x.id === 'single')!.rect; // число: W
    const p = { x: b.x + (b.w >> 1) + cx, y: b.y + (b.h >> 1) };
    for (const e of [{ kind: 'move', ...p }, { kind: 'down', ...p, button: 0 }, { kind: 'up', ...p, button: 0 }] as const) { app.input(e); app.tick(0); }
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); await app.settled(); app.tick(0); // число: Enter
    check();
    expect(app.layoutOf()).toBe('province');
    const RIGHT = keyCodeOf('ArrowRight', 'ArrowRight');
    app.input({ kind: 'key', code: RIGHT, qualifier: 0 });
    const v0 = app.shell.prov!.view.x;
    for (let i = 0; i < 12; i++) { app.tick(16667); check(); } // число: кадры 60 Гц
    expect(app.shell.prov!.view.x).toBeGreaterThan(v0); // камера шла
    app.input({ kind: 'keyup', code: RIGHT }); app.tick(16667); check(); // число: кадр
  }, 60_000);
});
