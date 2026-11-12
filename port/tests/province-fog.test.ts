// Туман войны провинции (кусок В2 этапа 6): view/province/fog.ts. Формулы — код theocracy.real 📖 (адреса — в fog.ts);
// сверка с эталоном — tests/province-view.test.ts (дальний вид: 88–90 % без тумана → 99,3–99,8 % с ним).
import { describe, expect, it } from 'vitest';
import { defaultParams, loadGame, type Building, type Man, type ManList, type Tribe } from '../src/core/index.ts';
import { createFrame } from '../src/view/index.ts';
import {
  blitLMask, BUILDING_VISION, CAP_VISION, cellIndex, cellVisible, CIRCLE, circleX, computeVisibility, edgeMask, FOG_MASKS, fogFiles,
  manToCell, manVision, ringMask, sameSide, sceneMap, screenFiles, screenFromState, screenVisibility, type Visibility,
} from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const P = defaultParams();
const tribe = (relation: number[]): Tribe => ({ id: 0, jewel: 0, relation, modification: [], mana: [], hasHighPriest: [], unkRect: [], unkFlag: 0 });
const man = (o: Partial<Man>): Man => ({ x: 0, y: 0, tribe: 0, visionBase: 5, building: 0, doing: 0, ...o } as Man);
const list = (singles: Man[]): ManList => ({ groups: [], singles } as unknown as ManList);
const bld = (o: Partial<Building>): Building => ({ type: 17, tribe: 0, x: 10, y: 20, w: 2, h: 2, ...o } as Building); // число: 17 — Hut (маска 2×2)

describe('таблицы из кода', () => {
  it('потолок обзора и обзор постройки — из бинарника (CAP_VISION 0x84c8631 = 20, +0x72 = 11 в FUN_081b5000)', () => {
    expect(CAP_VISION).toBe(20);
    expect(BUILDING_VISION).toBe(11);
  });
  it('маски края: ближний вид — vv*.raw, дальний — svv*.raw; у «всё видно» (0xff) маски нет (FUN_0807ae20)', () => {
    expect(Object.values(FOG_MASKS.near).every(f => /\/vv\d+\.raw$/.test(f))).toBe(true);
    expect(Object.values(FOG_MASKS.far).every(f => /\/svv\d+\.raw$/.test(f))).toBe(true);
    expect(FOG_MASKS.near[0xff]).toBeUndefined();
    expect(FOG_MASKS.near[251]).toBe('data/8/visible/vv001.raw'); // _DAT_0859fc4c = &vv001: (0x3ec)/4 = 251
    expect(fogFiles().length).toBe(26); // число: 13 vv + 13 svv
  });
});

describe('круг обзора (FUN_080746e0 / FUN_08074cb0)', () => {
  const dist = (a: number, b: number) => CIRCLE[(a + 32) * 65 + b + 32];
  it('расстояние — наименьшее r с a² + b² < r² − r + 1', () => {
    expect(dist(0, 0)).toBe(1);
    expect(dist(0, 1)).toBe(2); // 1 < 4 − 2 + 1
    expect(dist(1, 1)).toBe(2); // 2 < 3
    expect(dist(0, 2)).toBe(3); // 4 < 7
    expect(dist(-32, 0)).toBe(0); // вне таблицы радиусов
    expect(dist(31, 0)).toBe(32);
    for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) expect(dist(a, b)).toBe(dist(b, a));
  });
  it('приближённая x записи: v < 1 — v/2 к нулю, иначе ROUND((v + 1)/2) с округлением к чётному (x87)', () => {
    expect([-3, -2, -1, 0].map(circleX)).toEqual([-1, -1, 0, 0]);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(circleX)).toEqual([1, 2, 2, 2, 3, 4, 4, 4]);
  });
});

describe('кто видит', () => {
  it('своя сторона — то же племя или союз (5); племена 9, 10 — ни с кем (cTribe::IsSameSide)', () => {
    const ts = [tribe([0, 5, 3, 0, 0, 0, 0, 0, 0, 5, 5])];
    expect(sameSide(ts, 0, 0)).toBe(true);
    expect(sameSide(ts, 0, 1)).toBe(true);
    expect(sameSide(ts, 0, 2)).toBe(false);
    expect(sameSide(ts, 0, 3)).toBe(false);
    expect(sameSide(ts, 0, 9)).toBe(false);
    expect(sameSide(ts, 9, 0)).toBe(false);
  });
  it('клетка людей → клетка карты по таблице DAT_0865a420', () => {
    expect(manToCell(0, 0)).toEqual({ x: 0, y: 0 });
    expect(manToCell(30, 61)).toEqual({ x: 10, y: 21 }); // x%3 = 0, y%6 = 1 → (0, 1)
    expect(manToCell(31, 62)).toEqual({ x: 10, y: 20 }); // x%3 = 1, y%6 = 2 → (0, 0)
    expect(manToCell(32, 62)).toEqual({ x: 11, y: 21 }); // x%3 = 2, y%6 = 2 → (1, 1)
    expect(manToCell(32, 65)).toEqual({ x: 10, y: 22 }); // x%3 = 2, y%6 = 5 → (0, 2)
  });
  it('радиус человека: min(обзор касты, 20); в лесу ·VRADIUS_PERCENT_IN_FOREST/100, не меньше 1 (Man_UpdateVision)', () => {
    expect(manVision(8, 0, P)).toBe(8);
    expect(manVision(25, 0, P)).toBe(20);
    expect(manVision(8, 3, P)).toBe(Math.trunc(8 * P.VRADIUS_PERCENT_IN_FOREST / 100));
    expect(manVision(1, 3, P)).toBe(1);
  });
  it('маска «вокруг постройки» (FUN_081aff40): кольцо 3×3, занятая — бит 2', () => {
    const r = ringMask([1], 1, 1);
    expect([...r]).toEqual([1, 1, 1, 1, 2, 1, 1, 1, 1]);
    const r2 = ringMask([1, 1], 2, 1); // две клетки в ряд: каждая — соседка другой (бит 1 | 2)
    expect(r2[1 * 4 + 1]).toBe(3);
    expect(r2[1 * 4 + 2]).toBe(3);
  });
});

describe('видимость (computeVisibility)', () => {
  const grid = { w: 40, h: 80 }; // число: сетка 40×80
  const terrain = new Uint8Array(cellIndex(grid, 0, grid.h));
  const ts = [tribe([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])];
  const vis = (men: Man[], buildings: Building[] = []): Visibility =>
    computeVisibility({ province: { men: [list(men)], buildings }, terrain, grid, tribes: ts, playerTribe: 0, params: P });

  it('человек открывает круг; стороны тьмы — у видимых клеток с невидимыми соседями', () => {
    const v = vis([man({ x: 60, y: 120, visionBase: 3 })]); // клетка карты (20, 40) — середина сетки
    const c = manToCell(60, 120), i = cellIndex(grid, c.x, c.y);
    expect(v.count[i]).toBe(1);
    expect(v.sides[i]).toBe(0xff); // все соседи видны
    const n = [...v.count].filter(x => x > 0).length;
    expect(n).toBeGreaterThan(9);
    // край: есть видимые клетки, у которых не все стороны видны
    const edge = [...v.count.keys()].filter(k => v.count[k] > 0 && v.sides[k] !== 0xff);
    expect(edge.length).toBeGreaterThan(0);
    expect(edgeMask(v, i, false)).toBeNull();
    expect(edge.some(k => edgeMask(v, k, true) !== null)).toBe(true);
  });
  it('чужие, в постройке и призраки не видят', () => {
    expect([...vis([man({ x: 60, y: 120, tribe: 2 })]).count].every(x => x === 0)).toBe(true);
    expect([...vis([man({ x: 60, y: 120, building: 5 })]).count].every(x => x === 0)).toBe(true);
    expect([...vis([man({ x: 60, y: 120, doing: 10 })]).count].every(x => x === 0)).toBe(true);
  });
  it('у края карты — медленный путь с границами (FUN_08075620): ничего не выходит за сетку', () => {
    const v = vis([man({ x: 1, y: 7, visionBase: 20 })]);
    expect(v.count.length).toBe(cellIndex(grid, 0, grid.h));
    expect([...v.count].some(x => x > 0)).toBe(true);
    expect(vis([man({ x: 0xffff, y: 0xffff })]).count.every(x => x === 0)).toBe(true); // центр вне карты
  });
  it('постройка видит из средней клетки радиусом 11 + max(w, h)/2 и становится светлой; клетки — её (0x40)', () => {
    const v = vis([], [bld({})]);
    expect(v.litBuilding[0]).toBe(1);
    expect(v.owner[cellIndex(grid, 10, 20)]).toBe(0);
    expect([...v.count].filter(x => x > 0).length).toBeGreaterThan(100);
    const enemy = vis([], [bld({ tribe: 3 })]);
    expect(enemy.litBuilding[0]).toBe(0);
  });
  it('чужая постройка, на которую смотрит свой, «засвечивает» клетки вокруг себя (FUN_081b6540 → FUN_081b6310)', () => {
    const watcher = man({ x: 30, y: 60 * 3, visionBase: 2 }); // клетка карты (10, 60)
    const far = bld({ tribe: 3, x: 10, y: 61 });
    const v = vis([watcher], [far]);
    expect(v.litBuilding[0]).toBe(1);
    const alone = vis([], [far]);
    expect(alone.litBuilding[0]).toBe(0);
    const extra = [...v.count].reduce((a, x) => a + x, 0);
    const only = [...vis([watcher]).count].reduce((a, x) => a + x, 0);
    expect(extra).toBeGreaterThan(only);
  });
  it('cellVisible / edgeMask без видимости — всё видно', () => {
    expect(cellVisible(undefined, 5)).toBe(true);
    expect(edgeMask(undefined, 5, false)).toBeNull();
  });
});

describe('рисование с маской (LFB16_PutBitmap8C1_LAMask)', () => {
  it('канал · (маска + 1) >> 8; 255 — без изменений, ключ 0 пропускается', () => {
    const f = createFrame(4, 1);
    f.px.fill(7);
    const pal = new Uint16Array(256); pal[1] = 0xffff;
    const src = { width: 4, height: 1, pixels: new Uint8Array([1, 1, 0, 1]) };
    const mask = { width: 4, height: 1, pixels: new Uint8Array([255, 127, 0, 0]) };
    blitLMask(f, src, 0, 0, pal, mask, { x: 0, y: 0, w: 3, h: 1 });
    expect(f.px[0]).toBe(0xffff);
    expect(f.px[1]).toBe((15 << 11) | (31 << 5) | 15); // 31·128 >> 8 = 15, 63·128 >> 8 = 31
    expect(f.px[2]).toBe(7); // ключ
    expect(f.px[3]).toBe(7); // вне clip
  });
});

describe('экран: видимость считается из состояния и кэшируется', () => {
  it('новая партия, провинция 25', async () => {
    const { res } = await provRes();
    const s = screenFromState(loadGame(gameFile('data/campaign/init.dat')), 0x19); // число: провинция 25
    await res.load(screenFiles(s.province));
    const v = screenVisibility(res, s)!;
    expect(v).toBe(screenVisibility(res, s));
    expect(screenVisibility(res, { ...s, fog: undefined })).toBeUndefined();
    const m = sceneMap(res, s.province);
    expect(v.count.length).toBe(cellIndex(m.grid, 0, m.grid.h));
    expect([...v.count].some(x => x === 0)).toBe(true); // есть туман
    const other = screenVisibility(res, { ...s, fog: { ...s.fog!, forestPercent: 100 } })!;
    expect(other).not.toBe(v);
  });
});
