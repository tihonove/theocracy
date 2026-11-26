// Формулы звука (port/src/sound/formulas.ts) — stages/21-sound/out/sound-code.md; числа эталона — out/records/*.sound.log.
import { describe, expect, it } from 'vitest';
import {
  ambientStrips, ambientVolume, cellPixel, cornerCell, countTerrain, farOrigin, importance, loudness, manPixel, pan, positional,
} from '../../src/sound/formulas.ts';
import { POSITIONAL } from '../../src/sound/table.gen.ts';
import type { ProvinceTerrain } from '../../src/core/index.ts';
import { recordLines } from './lib.ts';

describe('cAO::GetImportance libmvos+0x82eb0 — ключ вытеснения (sound-code.md §1)', () => {
  it('ключ = pri·65536 + (L+R)/2 — все строки play/loop записей эталона (поле key) ✅', () => {
    const lines = [...recordLines('march-work-1'), ...recordLines('province-1'), ...recordLines('menu-click-1')].filter(l => l.key !== undefined);
    expect(lines.length).toBeGreaterThan(100);
    for (const l of lines) expect(importance(l.pri!, l.L!, l.R!), JSON.stringify(l)).toBe(l.key);
  });
  it('таблица: pri 20, (26, 0) → 1310733; pri 0, (256, 256) → 256; (23, 1) → 12 ✅', () => {
    expect([importance(20, 26, 0), importance(0, 256, 256), importance(0, 23, 1)]).toEqual([1310733, 256, 12]);
  });
  it('громкость «слышно» — (L+R)>>1 как short', () => { expect([loudness({ L: 1, R: 0 }), loudness({ L: 3, R: 3 })]).toEqual([0, 3]); });
});

describe('FUN_081a2360 — громкость и панорама (sound-code.md §4, дизассемблер)', () => {
  it('таблица значений', () => {
    // [dx, dy, div, R] → {L, R}: по ветвям псевдокода (base = (2R − s)/2; ближнее base/div, дальнее (base − |dx|/3)/div)
    expect(pan(0, 0, 1, 256)).toEqual({ L: 256, R: 256 });
    expect(pan(0, 0, 2, 256)).toEqual({ L: 128, R: 128 }); // человек: максимум 128
    expect(pan(0, 0, 3, 256)).toEqual({ L: 85, R: 85 }); // постройка
    expect(pan(0, 0, 80, 1344)).toEqual({ L: 16, R: 16 }); // дальний вид, человек
    expect(pan(90, 0, 2, 256)).toEqual({ L: 90, R: 105 }); // справа: base 211, R = 105, L = (211 − 30)/2
    expect(pan(-90, 0, 2, 256)).toEqual({ L: 105, R: 90 });
    expect(pan(100, 300, 2, 256)).toEqual({ L: 11, R: 28 });
    expect(pan(-100, -300, 2, 256)).toEqual({ L: 28, R: 11 });
    expect(pan(100, -300, 2, 256)).toEqual({ L: 11, R: 28 });
    expect(pan(600, 0, 2, 256)).toEqual({ L: 0, R: 0 }); // дальше 2R
  });
  it('граница: |dx| + |dy| = 2R — ещё слышно (база 0), +1 — тишина; дальнее ухо не уходит в минус', () => {
    expect(pan(300, 212, 1, 256)).toEqual({ L: 0, R: 0 });
    expect(pan(0, 512, 1, 256)).toEqual({ L: 0, R: 0 });
    expect(pan(0, 510, 1, 256)).toEqual({ L: 1, R: 1 });
    expect(pan(-400, 0, 1, 256)).toEqual({ L: 56, R: 0 });
  });
  it('аргументы — short (обрезка 16 бит)', () => { expect(pan(0x10000, 0, 1, 256)).toEqual(pan(0, 0, 1, 256)); });
});

describe('FUN_081a2900 — источник относительно камеры (sound-code.md §4)', () => {
  const near = { view: 0, x: 1000, y: 500, w: 800, h: 546 };
  it('ближний вид: центр окна — максимум, делитель места вызова', () => {
    expect(positional(1400, 773, POSITIONAL.man, near)).toEqual({ L: 128, R: 128 });
    expect(positional(1400, 773, POSITIONAL.building, near)).toEqual({ L: 85, R: 85 });
    expect(positional(1400 + 90, 773, POSITIONAL.man, near)).toEqual(pan(90, 0, 2, 256));
  });
  it('смещение ближнего вида (у постройки (0, h·30))', () => { expect(positional(1400, 773, 3, near, { x: 0, y: 30 })).toEqual(pan(0, 30, 3, 256)); });
  it('дальний вид: клетка под камерой, смещение (−2100, −1300), делитель ·40, радиус 1344', () => {
    const o = farOrigin(340, 192);
    const far = { view: 1, x: 340, y: 192, w: 800, h: 546 };
    expect(positional(o.x + 2100, o.y + 1300, POSITIONAL.man, far)).toEqual({ L: 16, R: 16 });
    expect(positional(o.x, o.y, POSITIONAL.man, far)).toEqual(pan(-2100, -1300, 80, 1344));
  });
  it('карта провинции (вид 2) — тишина', () => { expect(positional(0, 0, 1, { ...near, view: 2 })).toEqual({ L: 0, R: 0 }); });
  it('клетка дальнего вида: ромбовая поправка (все четыре ветки чётности)', () => {
    expect(farOrigin(0, 0)).toEqual({ x: 0, y: 0 });
    expect(farOrigin(1, 5)).toEqual({ x: -48, y: 30 });   // a, b чётные; 1·12 < 5·18 → строка +1
    expect(farOrigin(0, 7)).toEqual({ x: -48, y: 30 });   // b нечётная: (9−0)·12 < 1·18 — нет, строка 1
    expect(farOrigin(10, 0)).toEqual({ x: 0, y: 0 });     // a нечётная, b чётная: (9−1)·12 < 0 — нет поправки
    expect(farOrigin(17, 5)).toEqual({ x: 48, y: 30 });   // a нечётная, b чётная: (9−8)·12 < 5·18 → столбец и строка +1
    expect(farOrigin(10, 7)).toEqual({ x: 0, y: 60 });    // a, b нечётные: 1·12 < 1·18 → строка +1
    expect(farOrigin(10, 6)).toEqual({ x: 48, y: 30 });   // a, b нечётные, иначе → столбец +1
  });
  it('пиксели клеток: человек (FUN_080a0030) и клетка карты (cBuilding::vslot55)', () => {
    expect(manPixel(0, 0)).toEqual({ x: 16, y: -10 });
    expect(manPixel(3, 4)).toEqual({ x: 112, y: 30 });
    expect(cellPixel(2, 3)).toEqual({ x: 144, y: 90 });
    expect(cellPixel(2, 4)).toEqual({ x: 192, y: 120 });
  });
});

describe('FUN_081d5310 / FUN_081e8b00 — фон по местности (sound-code.md §7)', () => {
  const grid = (w: number, h: number, f: (i: number) => number): ProvinceTerrain => {
    const n = w * h + (h >> 1);
    return { w, h, flags: Uint8Array.from({ length: n + w }, (_, i) => f(i)), tiles: new Uint16Array(n + w) };
  };
  it('счёт типов: два прохода (строки y, y+2… и сдвиг W+1), 9 и 10 → 4, всего — все клетки', () => {
    const t = grid(10, 10, i => (i % 3 === 0 ? 9 : 2));
    const c = countTerrain(t, 1, 1, 3, 2);
    expect(c[0]).toBe(12);
    expect(c[2] + c[4]).toBe(12);
    expect(countTerrain(t, -1, 0, 2, 2)[0]).toBe(8);
  });
  it('клетка под камерой: полуклетки и ромбовая поправка (сравнения ≤)', () => {
    expect(cornerCell(0, 0, 96, 60)).toEqual({ x: 0, y: 0 });
    expect(cornerCell(3549, 1978, 96, 60)).toEqual({ x: 37, y: 65 }); // a, b нечётные: 96·28 ≤ 60·45 → столбец +1 (province-1 ✅)
    expect(cornerCell(340, 192, 18, 12)).toEqual(cornerCell(340, 192, 0x12, 0xc));
  });
  it('громкость петли: (mid/2 + сторона)·amb / всего; дальний вид — /4', () => {
    const strips = [[40, 0, 15], [40, 0, 31], [40, 0, 15]];
    expect(ambientVolume(strips, 2, 204, 0)).toEqual({ L: 51, R: 51 }); // ✅ siksag2 province-1 (на всех трёх полосах)
    expect(ambientVolume(strips, 2, 204, 1)).toEqual({ L: 12, R: 12 });
    expect(ambientVolume([[0], [0], [0]], 2, 204, 0)).toEqual({ L: 0, R: 0 });
  });
  it('полосы: три по cols/3 от клетки под камерой; строк H/ch + 1', () => {
    const t = grid(100, 200, () => 1);
    const st = ambientStrips({ view: 0, x: 0, y: 0, w: 800, h: 546 }, t);
    expect(st.map(s => s[0])).toEqual([2 * 2 * 10, 2 * 2 * 10, 2 * 2 * 10]);
    expect(st[0][1]).toBe(40);
  });
});
