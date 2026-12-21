// Этап 84, замечание 55: геометрия рамки человека под курсором (view/province/hover.ts) — без файлов игры (CI).
// Рамка = рамка попадания FUN_080991d0 / FUN_080992d0 (та же, что у manAtNear / manAtFar): каста 20×30 и 18×28 ✅ (кадры
// oracle55 A2–A4 — tests/feedback-84-55-oracle.test.ts), дальний вид 4×4 ✅ (F-*), сдвиг идущего — FUN_080997e0, отсечение
// окном карты; цвет 0xff3030 → (49, 48, 255) после развёртки 565 ✅.
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { createFrame, frameToRgba } from '../src/view/index.ts';
import {
  cellCenter, FAR, HOVER_RGB, hoverRect, MAN_H, MAN_RECTS, MAN_W, manAtFar, manAtNear, mapWindow, paintHoverRect, screenToWorld, type ManPose,
} from '../src/view/province/index.ts';
import type { Province } from '../src/core/index.ts';

const SCOUT = 3, SLAVE = 25, WALK = 1; // число: касты Scout (MAN_RECTS 20×30), Slave (18×28); doing = 1 — идёт
const man = (o: Partial<Man>): Man => ({ index: 1, x: 10, y: 10, building: 0, caste: SCOUT, casteField: SCOUT, tribe: 0, doing: 0, dir: 0, cur: [100, 0, 0, 0, 0], ...o } as unknown as Man);
const win = mapWindow(true), view = { x: 0, y: 0 };
const w = (p: { x: number; y: number }) => screenToWorld(p, view, win);

describe('рамка под курсором: геометрия', () => {
  it('ближний вид: рамка касты от центра клетки — 20×30 (Scout) и 18×28 (Slave)', () => {
    for (const [caste, w, h] of [[SCOUT, 20, 30], [SLAVE, 18, 28]] as const) {
      expect(MAN_RECTS[caste]!.slice(2)).toEqual([w, h]);
      const m = man({ caste }), c = cellCenter(m.x, m.y, MAN_W, MAN_H);
      const r = hoverRect(m, view, win, false)!;
      expect(r).toEqual({ x: c.x - (w >> 1) + win.x, y: c.y - h + 4 + win.y, w, h }); // число: MAN_RECTS [0, 4, w, h]
    }
  });
  it('рамка = рамка попадания: точка внутри рамки берёт того же человека (ближний и дальний вид)', () => {
    const m = man({ x: 12, y: 14 });
    const prov = { men: [{ groups: [], singles: [m] }], buildings: [] } as unknown as Province;
    const r = hoverRect(m, view, win, false)!;
    expect(manAtNear(w({ x: r.x + 1, y: r.y + 1 }), prov)).toBe(m);
    expect(manAtNear(w({ x: r.x + r.w - 1, y: r.y + r.h - 1 }), prov)).toBe(m);
    expect(manAtNear(w({ x: r.x + r.w + 1, y: r.y + 1 }), prov)).toBeNull();
    const f = hoverRect(m, view, win, true)!;
    expect([f.w, f.h]).toEqual([4, 4]); // число: FUN_080992d0 — 4×4
    expect(manAtFar(w({ x: f.x + 1, y: f.y + 1 }), prov)).toBe(m);
    expect(FAR.mw).toBeGreaterThan(0);
  });
  it('идущий: рамка со сдвигом FUN_080997e0 (направление 2 — вектор (−32, 0), половина шага — −16 по x)', () => {
    const m = man({ doing: WALK, dir: 2 });
    const pose: ManPose = { step: 2, dir: 2, endFrame: 4, stepAcc: 0 } as ManPose; // число: кадр 2 из 4 — k = 200 из 400
    const still = hoverRect(m, view, win, false)!, go = hoverRect(m, view, win, false, () => pose)!;
    expect(go.x - still.x).toBe(-16); // число: −32 · 200 / 400
    expect(go.y).toBe(still.y);
    const far = hoverRect(m, view, win, true)!, farGo = hoverRect(m, view, win, true, () => pose)!;
    expect(farGo.x - far.x).toBe(-3); // число: дальний — сдвиг / 5, к нулю: −16 / 5 → −3
  });
  it('в постройке — рамки нет', () => {
    expect(hoverRect(man({ building: 7 }), view, win, false)).toBeNull();
    expect(hoverRect(man({ building: 7 }), view, win, true)).toBeNull();
  });
  it('четыре линии в 1 пикс. цветом (49, 48, 255), отсечение окном карты', () => {
    const f = createFrame(), r = { x: 100, y: 100, w: 20, h: 30 };
    paintHoverRect(f, r, win);
    const rgba = frameToRgba(f), at = (x: number, y: number) => [...rgba.subarray((y * 800 + x) * 4, (y * 800 + x) * 4 + 3)];
    expect(HOVER_RGB).toEqual([0x30, 0x30, 0xff]);
    expect(at(100, 100)).toEqual([49, 48, 255]); expect(at(119, 129)).toEqual([49, 48, 255]); expect(at(110, 129)).toEqual([49, 48, 255]);
    expect(at(110, 110)).toEqual([0, 0, 0]); // внутри пусто
    let n = 0;
    for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 2] === 255) n++;
    expect(n).toBe(2 * 20 + 2 * 28); // число: периметр 20×30
    // у края окна карты (правый край — x = win.x + win.w): правая линия за окном не рисуется
    const g = createFrame(), e = { x: win.x + win.w - 10, y: 200, w: 20, h: 30 };
    paintHoverRect(g, e, win);
    const q = frameToRgba(g);
    let out = 0, inside = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) if (q[(y * 800 + x) * 4 + 2] === 255) (x >= win.x + win.w ? out++ : inside++);
    expect(out).toBe(0);
    expect(inside).toBe(2 * 10 + 28); // число: верх и низ по 10 пикс., левая линия 28 (+ углы)
    // сверху (за полосой окна) — верхняя линия срезана
    const h = createFrame();
    paintHoverRect(h, { x: 100, y: win.y - 5, w: 20, h: 30 }, win);
    expect(frameToRgba(h)[((win.y - 1) * 800 + 105) * 4 + 2]).toBe(0);
  });
});
