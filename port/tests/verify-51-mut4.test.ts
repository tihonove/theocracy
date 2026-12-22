// Этап 51, заход 2б: дыра N11 прерванного валидатора (core/fog.ts fogSync: живой туман прошлого посещения при входе заново) и
// тесты-убийцы прохода мутаций по core/fog.ts и combat/fog.ts (stages/51-verify-tails-2/out/mutations.md, «Заход 2б»).
// Ожидания — по коду оригинала (📖), не эталон.
import { describe, expect, it } from 'vitest';
import { FOG_BUILDING_VISION, countFog, fogSync, liveFogNew, manToCell, type Building, type FogCount, type LiveFog } from '../src/core/index.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { fogInput } from '../src/combat/fog.ts';
import { BLD, FOREST, field, frame, put, setCell, walk as walkTo, type Field } from './lib/move.ts';

const STORE1 = 1; // число: тип Store1 (3×2, маска — все 6 клеток)
const FOE = 3; // число: чужое племя

/** Поле 30×30 клеток, чужие Store1, один свой одиночка с радиусом `R`; путь — клетки людей по кадрам (как mut3 «V16»). */
function walk(blds: [number, number][], R: number, path: [number, number][]): { lit: number[][]; lf: LiveFog; inp: FogCount } {
  const man = { index: 1, x: path[0][0], y: path[0][1], tribe: 0, building: 0, cur: [1, 1, 1, 1], doing: 0, visionBase: 4, caste: 1 };
  const p = { buildings: blds.map(([x, y], k) => ({ index: 100 + k, type: STORE1, tribe: FOE, x, y, w: 3, h: 2 })), men: [{ groups: [], singles: [man] }] };
  const tribes = Array.from({ length: 11 }, () => ({ relation: new Array<number>(11).fill(0) })); // число: 11 племён
  const inp = { province: p, grid: { w: 30, h: 30 }, tribes, playerTribe: 0, buildingVision: FOG_BUILDING_VISION, // число: сетка 30×30
    mask: (b: Building) => FOOTPRINTS[b.type].mask, radius: () => R } as unknown as FogCount;
  let lf = liveFogNew(inp, 1);
  const lit = [[...lf.lit]];
  path.slice(1).forEach(([x, y], k) => { man.x = x; man.y = y; lf = fogSync(lf, inp, k + 2); lit.push([...lf.lit]); });
  return { lit, lf, inp };
}

/** Клетка людей, чья клетка карты — (cx, cy) (manToCell). */
function manAt(cx: number, cy: number): [number, number] {
  for (let y = Math.max(0, cy * 3 - 6); y < cy * 3 + 6; y++) for (let x = Math.max(0, cx * 3 - 6); x < cx * 3 + 6; x++) { // число: клетка карты — 3×3 людей
    const c = manToCell(x, y);
    if (c.x === cx && c.y === cy) return [x, y];
  }
  throw new Error(`нет клетки людей для (${cx},${cy})`);
}

/** То же, что walk, но постройки — [тип, x, y] (чужие), путь — клетки карты; проверяет, что следы не пересекаются. */
function walkCells(blds: [number, number, number][], R: number, cells: [number, number][], H = 30): { lit: string[]; lf: LiveFog; inp: FogCount; bCount: number[][] } { // число: высота сетки по умолчанию
  const path = cells.map(([x, y]) => manAt(x, y));
  const man = { index: 1, x: path[0][0], y: path[0][1], tribe: 0, building: 0, cur: [1, 1, 1, 1], doing: 0, visionBase: 4, caste: 1 };
  const p = { buildings: blds.map(([t, x, y], k) => ({ index: 100 + k, type: t, tribe: FOE, x, y, w: FOOTPRINTS[t].w, h: FOOTPRINTS[t].h })), men: [{ groups: [], singles: [man] }] };
  const tribes = Array.from({ length: 11 }, () => ({ relation: new Array<number>(11).fill(0) })); // число: 11 племён
  const inp = { province: p, grid: { w: 30, h: H }, tribes, playerTribe: 0, buildingVision: FOG_BUILDING_VISION, // число: ширина сетки 30
    mask: (b: Building) => FOOTPRINTS[b.type].mask, radius: () => R } as unknown as FogCount;
  let lf = liveFogNew(inp, 1);
  const occupied = lf.owner.filter(o => o >= 0).length, cellsOfMasks = p.buildings.reduce((s, b) => s + FOOTPRINTS[b.type].mask.filter(Boolean).length, 0);
  expect(occupied, 'следы построек не пересекаются').toBe(cellsOfMasks);
  const lit = [lf.lit.join('')], bCount = [[...lf.bCount]];
  path.slice(1).forEach(([x, y], k) => { man.x = x; man.y = y; lf = fogSync(lf, inp, k + 2); lit.push(lf.lit.join('')); bCount.push([...lf.bCount]); });
  return { lit, lf, inp, bCount };
}

/** Сцена V16 (mut3):Store1 у (3,9) и (3,11), R = 2, клетки (5,11) → (3,11) → (5,11) — живая засветка 00, с нуля 11. */
const V16 = (): ReturnType<typeof walk> => walk([[3, 9], [3, 11]], 2, [[15, 35], [9, 35], [15, 35]]); // число: сцена перебора V16

// У оригинала карта тумана заводится при входе: cProvince::vslot1 0x81c81d0 → FUN_08077ad0 (cMap: все 15 байт каждой клетки := 0,
// в т. ч. счётчик глаз), затем Place построек (FUN_081b3850 → FUN_081b6100: +0x11 := 0, +0x15 := 0, кольцо) и Appear людей —
// счёт с нуля 📖 (work/4-balance/readable/theocracy.real/cProvince.c:18878, 5508–5606; cBuilding.c:653, 2501). Порт: вход ставит
// screen.frames = 0, а Province.fogLive прошлого посещения остаётся — его кадр больше нового; fogSync считает такой туман заново.
describe('N11: вход заново — живой туман прошлого посещения (кадр больше нового) не догоняется, а считается с нуля 📖', () => {
  it('юнит: путь V16 (засветка 00), затем fogSync с кадром меньше прежнего — lit и счётчики = countFog (11)', () => {
    const { lf, inp, lit } = V16();
    expect(lit.map(l => l.join(''))).toEqual(['11', '11', '00']); // число: засветка по кадрам (гистерезис кольца)
    expect(lf.frame).toBe(3); // число: кадр последней сверки
    const zero = countFog(inp);
    expect(Array.from(zero.litBuilding)).toEqual([1, 1]); // число: с нуля обе светлые
    for (const fr of [1, 2]) { // число: первый кадр нового посещения (1) и кадр «на один назад» (2 = 3 − 1)
      const { lf: old, inp: i2 } = V16();
      const again = fogSync(old, i2, fr);
      expect(again, `кадр ${fr}`).not.toBe(old);
      expect(again.lit, `кадр ${fr}`).toEqual([1, 1]);
      expect(again.count, `кадр ${fr}`).toEqual(Array.from(zero.count));
      expect(again.frame).toBe(fr);
    }
  });
  it('юнит: тот же кадр (вход заново, номер совпал с последним кадром прошлого посещения) — тоже с нуля', () => {
    const { lf, inp } = V16();
    const again = fogSync(lf, inp, 3); // число: кадр = прежнему
    expect(again.lit).toEqual([1, 1]);
    expect(again.count).toEqual(Array.from(countFog(inp).count));
  });

  /** Поле 30×30 (lib/move.ts) с чужими Store1 у (3,9) и (3,11) (флаги следа 0x42 — маска по флагам = FOOTPRINTS). */
  function scene(): { f: Field; zero: () => number[]; count: () => number[] } {
    const f = field(30, 30); // число: поле 30×30
    const p = f.s.save.game.realm.provinces.items[f.province], g = f.s.save.game;
    p.buildings = ([[3, 9], [3, 11]] as const).map(([x, y], k) => ({ ...({} as Building), index: 100 + k, type: STORE1, tribe: FOE, x, y, w: 3, h: 2 })); // число: сцена V16
    for (const b of p.buildings) { // след: строки — «влево-вниз», столбцы — «вправо-вниз» (как core/fog.ts place)
      let row = { x: b.x, y: b.y };
      for (let r = 0; r < b.h; r++) {
        let q = row;
        for (let c = 0; c < b.w; c++) { setCell(f, q.x, q.y, BLD); q = { x: q.x + (q.y & 1 ? 0 : 1), y: q.y + 1 }; }
        row = { x: row.x - (row.y & 1 ? 1 : 0), y: row.y + 1 };
      }
    }
    const v = () => countFog(fogInput(f.s, p, f.t, f.params, g.playerTribe));
    return { f, zero: () => Array.from(v().litBuilding), count: () => Array.from(v().count) };
  }

  it('через игру (stepInPlace): войти, пройти (5,33) → (12,30), выйти, войти — живой туман первого кадра нового посещения = счёту с нуля', () => {
    const { f, zero, count } = scene();
    const p = f.s.save.game.realm.provinces.items[f.province];
    const m = put(f, 'Swordsman', 5, 33, f.s.save.game.playerTribe); // число: клетка людей начала пути (найдена перебором)
    m.visionBase = 2; // число: обзор — круг радиуса 2
    frame(f);
    expect(p.fogLive!.lit).toEqual(zero());
    const w = walkTo(f, m, { x: 12, y: 30 }, 200); // число: цель пути, предел кадров
    expect(w.frames).toBeGreaterThan(0);
    expect([m.x, m.y]).toEqual([12, 30]); // число: дошёл
    expect(p.fogLive!.lit, 'гистерезис: живая засветка ≠ счёту с нуля').toEqual([0, 0]); // число: живая засветка после пути
    expect(zero()).toEqual([1, 1]); // число: с нуля
    expect(p.fogLive!.frame).toBeGreaterThan(2); // число: кадр прошлого посещения больше первого кадра нового
    frame(f, [{ type: 'leaveProvince' }]);
    expect(f.s.screen.kind).toBe('realm');
    m.cur[0] = m.max[0]; // поле 30×30 меньше рамки малой карты: при выходе человеку нет места — Man_Die; мёртвый при входе — призрак (этап 88), а сцена про живого
    expect(p.fogLive, 'при выходе живой туман остаётся').toBeDefined();
    frame(f, [{ type: 'enterProvince', province: f.province }]); // вход и первый кадр провинции в том же такте
    expect(f.s.screen.kind === 'province' && f.s.screen.frames).toBe(1); // число: первый кадр нового посещения
    expect(p.fogLive!.frame).toBe(1); // число: сверен в первом кадре
    expect([m.x, m.y]).toEqual([12, 30]); // число: стоит, где был
    expect(p.fogLive!.lit).toEqual([1, 1]); // число: = счёту с нуля
    expect(p.fogLive!.count).toEqual(count());
    frame(f);
    expect(p.fogLive!.frame).toBe(2); // число: дальше — ведётся на месте
    expect(p.fogLive!.lit).toEqual([1, 1]); // число: засветка
  });
});

// N10 (прерванный валидатор: «эквивалентен на практике ❓»): fogOps.move — быстрый путь (разность кругов FUN_08075140) только если
// ОБА круга целиком внутри (FUN_08075270: FUN_080750e0 для старой и для новой клетки 📖 cProvince.c:5020–5021); иначе снятие
// старого (FUN_08075620 −1), затем постановка нового (+1). Шаг с клетки у края (2,12) (R = 2: 0 < x − r — нет) внутрь (3,12):
// снятие и постановка проводят общие клетки кругов через 0 — счётчик чужого Quarry кольцом соседа (Boathouse вплотную)
// теряется (гистерезис FUN_081b6310: +0x16 := 0 на время обхода); разность их не трогает. Обратный шаг (у края — снятие и
// постановка в обоих случаях) это показывает: Boathouse гаснет. Сцена найдена перебором мутант-против-порта.
describe('N10: шаг глаза с клетки у края внутрь — снятие и постановка, не разность кругов (FUN_08075270: оба круга внутри) 📖', () => {
  const SCENE: [number, number, number][] = [[7, 3, 8], [3, 1, 8]]; // число: чужие Boathouse (тип 7) у (3,8) и Quarry (тип 3) у (1,8)
  it('Boathouse и Quarry у левого края, R = 2: (2,12) → (3,12) → (2,12) — засветка 11, 11, 01; +0x11 по кадрам', () => {
    const r = walkCells(SCENE, 2, [[2, 12], [3, 12], [2, 12]]); // число: клетки карты пути
    expect(r.lit).toEqual(['11', '11', '01']); // число: засветка по кадрам (разность дала бы 11, 11, 11)
    expect(r.bCount).toEqual([[2, 9], [2, 7], [0, 9]]); // число: +0x11 по кадрам (разность: [4, 4] на втором)
    expect(Array.from(countFog(r.inp).litBuilding)).toEqual([1, 1]); // число: с нуля — обе светлые (расхождение — гистерезис)
  });
  // Сцена-щуп границы FUN_080750e0 (fastAt): чужие Armourer (тип 6) и Goldsmith1 (тип 4) вплотную, свой глаз R = 2 идёт на
  // клетку вправо дважды. Второй шаг разностью кругов (оба круга внутри) — засветка 11, 11, 01; снятием и постановкой (хоть один
  // круг у края) — 11, 11, 11. Сдвигом сцены к каждому краю граница проверяется с обеих сторон (найдено перебором; 📖 FUN_08075270).
  const probe = (x0: number, y0: number, cells: [number, number][], H = 30) => walkCells([[6, x0, y0 - 5], [4, x0 + 2, y0 - 1]], 2, cells, H).lit.join(' '); // число: Armourer, Goldsmith1 — смещения сцены
  it('внутри (x − r = 1 > 0): второй шаг — разность кругов: 11 11 01', () => {
    expect(probe(2, 14, [[2, 14], [3, 14], [4, 14]])).toBe('11 11 01'); // число: клетки пути
  });
  it('левый край (x − r = 0 — не внутри): второй шаг — снятие и постановка: 11 11 11 (FUN_080750e0: 0 < x − r)', () => {
    expect(probe(1, 14, [[1, 14], [2, 14], [3, 14]])).toBe('11 11 11'); // число: клетки пути
  });
  it('верх (y − 2r = 2 — не внутри): 11 11 11 (FUN_080750e0: 2 < y − 2r)', () => {
    expect(probe(2, 6, [[2, 6], [3, 6], [4, 6]])).toBe('11 11 11'); // число: клетки пути
  });
  it('низ (H = 22: y + 2 + 2r = 20 = H − 2 — не внутри): 11 11 11 (FUN_080750e0: y + 2 + 2r < H − 2)', () => {
    expect(probe(2, 14, [[2, 14], [3, 14], [4, 14]], 22)).toBe('11 11 11'); // число: клетки пути, высота 22
    expect(probe(2, 14, [[2, 14], [3, 14], [4, 14]], 23)).toBe('11 11 01'); // число: высота 23 — уже внутри
  });
  it('правый край (шаг (26,14) → (27,14): x + r + 1 = 30 = W у новой — не внутри): 11 11 11 — проверяются обе клетки, не только старая', () => {
    expect(probe(25, 14, [[25, 14], [26, 14], [27, 14]])).toBe('11 11 11'); // число: клетки пути
  });
});

// ---------------------------------------------------------------- проход по core/fog.ts: клетка FUN_08074e40, постройка FUN_081b6540, кольцо FUN_081b6310
/** Вход счёта: сетка w×h, чужие постройки [тип, x, y], свои одиночки [клетка карты x, y, радиус], круги Nature1. */
function inpOf(w: number, h: number, blds: [number, number, number][], men: [number, number, number][], eyes: { x: number; y: number; r: number; n: number }[] = []): FogCount {
  const ms = men.map(([cx, cy, R], k) => { const [x, y] = manAt(cx, cy); return { index: 1 + k, x, y, tribe: 0, building: 0, cur: [1, 1, 1, 1], doing: 0, visionBase: R, caste: 1 }; });
  const p = { buildings: blds.map(([t, x, y], k) => ({ index: 100 + k, type: t, tribe: FOE, x, y, w: FOOTPRINTS[t].w, h: FOOTPRINTS[t].h })), men: [{ groups: [], singles: ms }] };
  const tribes = Array.from({ length: 11 }, () => ({ relation: new Array<number>(11).fill(0) })); // число: 11 племён
  return { province: p, grid: { w, h }, tribes, playerTribe: 0, buildingVision: FOG_BUILDING_VISION, mask: (b: Building) => FOOTPRINTS[b.type].mask,
    radius: (m: { visionBase: number }) => m.visionBase, eyes } as unknown as FogCount;
}
/** Стороны тьмы по счётчикам (FUN_08074e40: клетка стала видна / тёмной — бит (k ^ 4) у соседа в направлении k; соседи —
 *  разности индексов FUN_080781d0). Ведутся по переходам 0 ↔ 1, значит равны этому выводу из «счётчик > 0». */
function sidesOf(count: ArrayLike<number>, W: number): number[] {
  const D = [-(2 * W + 1), -W, 1, W + 1, 2 * W + 1, W, -1, -(W + 1)], n = count.length, s = new Array<number>(n).fill(0); // число: 8 направлений FUN_080781d0
  for (let i = 0; i < n; i++) if (count[i] > 0) for (let k = 0; k < 8; k++) { const j = i + D[k]; if (j >= 0 && j < n) s[j] |= 1 << (k ^ 4); } // число: 8 соседей, противоположное — k ^ 4
  return s;
}

describe('проход по туману: стороны тьмы, края массива, круг Nature1 n > 1, кольцо — только бит 1 маски 📖', () => {
  it('стороны тьмы живого тумана после пути (V16 и сцена N10) = выводу из счётчиков: снятие гасит бит, если сосед стал тёмным', () => {
    for (const r of [V16(), walkCells([[7, 3, 8], [3, 1, 8]], 2, [[2, 12], [3, 12], [2, 12], [6, 12], [6, 16]])]) { // число: пути сцен
      expect(r.lf.sides).toEqual(sidesOf(r.lf.count, 30)); // число: ширина сетки
      expect(r.lf.sides.some(x => x)).toBe(true);
    }
    // шаг, после которого часть прежде видимых клеток тёмная: их соседи теряют бит
    const r = walkCells([], 3, [[15, 15], [16, 15], [17, 15], [20, 15], [20, 19]]); // число: путь по пустому полю
    expect(r.lf.sides).toEqual(sidesOf(r.lf.count, 30)); // число: ширина сетки
    expect(r.lf.sides).toEqual(Array.from(countFog(r.inp).sides));
  });
  it('два своих с общими клетками кругов: один уходит — у клеток, где счётчик 2 → 1, стороны тьмы соседей не гаснут', () => {
    const inp = inpOf(30, 30, [], [[12, 14, 3], [14, 14, 3]]); // число: два глаза радиуса 3 рядом
    let lf = liveFogNew(inp, 1);
    const man = (inp.province.men[0] as unknown as { singles: { x: number; y: number }[] }).singles[1];
    for (const [k, [cx, cy]] of ([[15, 14], [16, 14], [18, 16], [22, 20]] as const).entries()) { // число: путь второго
      [man.x, man.y] = manAt(cx, cy);
      lf = fogSync(lf, inp, k + 2);
      expect(lf.sides, `шаг ${k}`).toEqual(sidesOf(lf.count, 30)); // число: ширина сетки
      expect(lf.sides, `шаг ${k}`).toEqual(Array.from(countFog(inp).sides));
    }
  });
  it('клетка (0,2) видна — сосед «вверх на 2 строки» — клетка 0: у неё бит 4 (FUN_08074e40 соседей не отсекает; клетка 0 в сетке)', () => {
    const v = countFog(inpOf(30, 30, [], [[1, 3, 2]])); // число: свой у (1,3), радиус 2 — круг задевает (0,2)
    expect(v.count[61]).toBeGreaterThan(0); // число: fogCell(0, 2) = 30·2 + 0 + 1
    expect(v.sides[0]).toBe(16); // число: бит (0 ^ 4) — только сосед (0,2)
    expect(v.count[0]).toBe(0); // клетка 0 сама не трогается (строки < 2 вне FUN_08078300)
  });
  it('нечётная высота, глаз у правого нижнего края: массивы живого тумана — ровно на клетки сетки (сосед за последней клеткой не пишется)', () => {
    expect(countFog(inpOf(30, 31, [], [[28, 26, 4]])).count[30 * 28 + 30 + 14]).toBe(1); // число: клетка (30,28) = (0,29) — её сосед «вниз на 2 строки» за сеткой
    for (let x = 24; x <= 29; x++) for (let y = 22; y <= 28; y++) { // число: клетки у правого нижнего края сетки 30×31
      const inp = inpOf(30, 31, [], [[x, y, 4]]); // число: сетка 30×31, радиус 4 — у (28,26) задевает клетку (W, H − 3) чётной строки
      const lf = liveFogNew(inp, 1), n = 30 * 31 + 15; // число: fogCell(0, 31)
      expect([lf.count.length, lf.sides.length, lf.owner.length], `(${x},${y})`).toEqual([n, n, n]);
    }
  });
  it('круг Nature1 с n = 2 над чужой Store1: +0x11 растёт по 2 — засветка при «стал d» (FUN_081b6540: +0x11 == d), а не «стал 1»', () => {
    const [ex, ey] = manAt(11, 13); // число: клетка карты под следом Store1 у (10,12)
    const v = countFog(inpOf(30, 30, [[STORE1, 10, 12]], [], [{ x: ex, y: ey, r: 3, n: 2 }])); // число: радиус 3, n = 2
    expect(Array.from(v.litBuilding)).toEqual([1]);
  });
  it('кольцо засветки — клетки бита 1 маски FUN_081aff40, не бит 2: у дороги 1×1 (клетка без занятых соседей) своя клетка кольцом не считается', () => {
    const ROAD = 2; // число: тип RoadStone_N (1×1, маска [1])
    const blds: [number, number, number][] = [[ROAD, 10, 12]]; // число: чужая дорога
    const men: [number, number, number][] = [[10, 10, 2]]; // число: свой над ней, радиус 2
    const withB = countFog(inpOf(30, 30, blds, men)), noB = countFog(inpOf(30, 30, [], men));
    expect(Array.from(withB.litBuilding)).toEqual([1]);
    const own = 30 * 12 + 10 + 6; // число: fogCell(10, 12)
    expect(withB.owner[own]).toBe(0);
    expect(withB.count[own]).toBe(noB.count[own]); // бит 2 — не трогается
    const diff = withB.count.map((c, i) => c - noB.count[i]);
    expect(diff.filter(d => d === 1).length).toBe(8); // число: 8 соседей — кольцо
    expect(diff.filter(d => d !== 0 && d !== 1).length).toBe(0);
  });
  it('кольцо у края — клетки в рамке FUN_08078300 (x ∈ [0, W], y ∈ [2, H − 4]; FUN_080781d0: x0 = 0, y0 = 2, x1 = W, y1 = H − 4)', () => {
    const ROAD = 2, W = 30, H = 30; // число: дорога 1×1; сетка 30×30
    const cell = (x: number, y: number) => W * y + x + (y >> 1);
    /** Кольцо дороги в (x, y), свой глаз в клетке (ex, ey) радиуса 3: прибавка счётчиков от кольца по клеткам. */
    const ring = (x: number, y: number, ex: number, ey: number) => {
      const men: [number, number, number][] = [[ex, ey, 3]]; // число: радиус 3
      const a = countFog(inpOf(W, H, [[ROAD, x, y]], men)), b = countFog(inpOf(W, H, [], men));
      expect(Array.from(a.litBuilding), `дорога (${x},${y}) светится`).toEqual([1]);
      return (cx: number, cy: number) => a.count[cell(cx, cy)] - b.count[cell(cx, cy)];
    };
    const left = ring(0, 12, 1, 12); // число: дорога у левого края, глаз (1,12)
    expect([left(0, 10), left(0, 14)]).toEqual([1, 1]); // число: x = 0 — в рамке
    const right = ring(W, 13, W - 2, 12); // число: нечётная строка — x = W есть; глаз (28,12)
    expect([right(W, 11), right(W, 15)]).toEqual([1, 1]); // число: x = W — в рамке
    const top = ring(10, 4, 10, 7); // число: дорога у верха, глаз (10,7)
    expect([top(10, 2), top(10, 6)]).toEqual([1, 1]); // число: y = 2 — в рамке
    const bottom = ring(10, 24, 10, 21); // число: дорога у низа, глаз (10,21)
    expect([bottom(10, 26), bottom(10, 22)]).toEqual([1, 1]); // число: y = H − 4 = 26 — в рамке
    const below = ring(10, 25, 10, 23); // число: дорога в строке 25, глаз (10,23)
    expect([below(10, 27), below(10, 23)]).toEqual([0, 1]); // число: y = 27 > H − 4 — вне рамки
  });
  it('радиус 32 (MaxVisibleRadius, FUN_080759b0: Fatal только при > 0x20) — круг ставится', () => {
    const v = countFog(inpOf(100, 160, [], [[50, 80, 32]])); // число: сетка 100×160, глаз в середине, радиус 32
    expect(v.count[100 * 80 + 50 + 40]).toBe(1); // число: fogCell(50, 80) — центр круга
    expect(v.count.reduce((n, c) => n + c, 0)).toBeGreaterThan(1000); // число: круг радиуса 32 — тысячи клеток
  });
});

// FUN_080759b0 → FUN_08075620 (медленный путь: круг не целиком внутри): радиус 0 → 1; > 0x20 — Fatal; центр вне [0, W) × [0, H) —
// ничего; запись таблицы — в приближённых координатах (x + circleX(j − i), y + (i − 0x20) + (j − 0x20)), берётся при
// x0 ≤ X ≤ x0 + x1 и y0 ≤ Y < y0 + y1 (рамка FUN_080781d0: 0, 2, W, H − 4 — т. е. X ≤ W, Y < H − 2), клетка — по индексу записи 📖.
/** Клетки «x,y» со счётчиком > 0 от одного своего глаза в клетке (ex, ey) радиуса R (сетка W×H). */
function seen(W: number, H: number, ex: number, ey: number, R: number): string[] {
  const v = countFog(inpOf(W, H, [], [[ex, ey, R]])), out: string[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W + (y & 1); x++) if (v.count[W * y + x + (y >> 1)]) out.push(`${x},${y}`);
  return out;
}
describe('проход по туману: медленный путь круга (FUN_08075620) — центр, рамка, приближённые координаты, радиус 0 и 32 📖', () => {
  it('центр: x = 0 — круг есть; x = W (последняя клетка нечётной строки) и y = H — ничего (проверка центра: 0 ≤ x < W, 0 ≤ y < H)', () => {
    expect(seen(30, 30, 0, 13, 2)).toEqual(['0,11', '30,11', '0,12', '0,13', '1,13', '30,13', '0,14', '0,15']); // число: клетки круга (запись по индексу — и через край строки)
    expect(seen(30, 30, 30, 13, 2)).toEqual([]); // число: центр (30,13)
    expect(seen(30, 30, 10, 30, 3)).toEqual([]); // число: центр (10,30) — y = H
    expect(seen(30, 30, 10, 0, 3)).toEqual(['9,2', '10,2', '11,2', '10,3', '11,3']); // число: центр (10,0) — y = 0 есть, строки < 2 отсечены
  });
  it('рамка: X = 0 и X = W берутся, Y = 2 берётся, Y = H − 2 — нет', () => {
    expect(seen(30, 30, 1, 12, 3).filter(c => c.startsWith('0,'))).toEqual(['0,10', '0,11', '0,12', '0,13', '0,14']); // число: столбец x = 0
    expect(seen(30, 30, 28, 12, 3).filter(c => c.startsWith('30,'))).toEqual(['30,11', '30,13']); // число: столбец x = W = 30
    expect(seen(30, 30, 10, 4, 3).filter(c => c.endsWith(',2'))).toEqual(['9,2', '10,2', '11,2']); // число: строка y = 2
    const low = seen(30, 30, 10, 25, 3); // число: центр (10,25)
    expect(low.filter(c => c.endsWith(',27')).length).toBe(3); // число: строка 27 = H − 3 — в рамке
    expect(low.filter(c => c.endsWith(',28')).length).toBe(0); // число: строка 28 = H − 2 — вне
  });
  it('у края круг целиком в рамке — медленный путь даёт тот же круг, что быстрый (21 клетка R = 3); у самого края — отсечённый, без «перелива»', () => {
    const shift = (cs: string[], dx: number) => cs.map(c => { const [x, y] = c.split(',').map(Number); return `${x + dx},${y}`; });
    expect(seen(30, 30, 3, 14, 3)).toEqual(shift(seen(30, 30, 10, 14, 3), -7)); // число: (3,14) — медленный путь (0 < x − r нет), (10,14) — быстрый
    expect(seen(30, 30, 3, 14, 3).length).toBe(21); // число: клеток круга R = 3
    expect(seen(30, 30, 0, 14, 3)).toEqual(['0,11', '1,11', '0,12', '1,12', '0,13', '1,13', '2,13', '0,14', '1,14', '0,15', '1,15', '2,15', '0,16', '1,16', '0,17', '1,17']); // число: клетки
    expect(seen(30, 30, 29, 14, 3)).toEqual(['29,11', '30,11', '28,12', '29,12', '28,13', '29,13', '30,13', '28,14', '29,14', '28,15', '29,15', '30,15', '28,16', '29,16', '29,17', '30,17']); // число: клетки
  });
  it('радиус 0 — как 1 (FUN_080759b0: param_4 == 0 → 1): клетка под глазом видна; шаг с радиусом 0 ведёт круг', () => {
    expect(seen(30, 30, 10, 14, 0)).toEqual(['10,14']); // число: центр (10,14)
    expect(seen(30, 30, 0, 14, 0)).toEqual(['0,14']); // число: у края — медленный путь
    const r = walkCells([], 0, [[10, 14], [11, 14], [12, 16], [1, 16], [0, 16]]); // число: путь глаза радиуса 0 (шаги, перенос, у края)
    expect(r.lf.count).toEqual(Array.from(countFog(r.inp).count));
    expect(r.lf.count.reduce((a, b) => a + b, 0)).toBe(1); // число: одна клетка
  });
  it('радиус 32 — шаг ведёт круг (move: > 0x20 — нет, 32 — есть)', () => {
    const inp = inpOf(100, 160, [], [[50, 80, 32]]); // число: сетка 100×160, глаз радиуса 32
    let lf = liveFogNew(inp, 1);
    const man = (inp.province.men[0] as unknown as { singles: { x: number; y: number }[] }).singles[0];
    for (const [k, [cx, cy]] of ([[51, 80], [51, 82], [52, 83]] as const).entries()) { // число: шаги в соседние клетки
      [man.x, man.y] = manAt(cx, cy);
      lf = fogSync(lf, inp, k + 2);
    }
    expect(lf.count).toEqual(Array.from(countFog(inp).count));
  });
  it('круги Nature1 с n = 0 (снятые) — не ставятся и не снимаются: стороны тьмы и счётчики = счёту без них (и при смене места такого круга)', () => {
    const [ex, ey] = manAt(10, 14), [fx, fy] = manAt(12, 16); // число: клетки кругов
    const inp = inpOf(30, 30, [], [[20, 20, 2]], [{ x: ex, y: ey, r: 3, n: 0 }]); // число: свой у (20,20), круг Nature1 n = 0
    const bare = countFog(inpOf(30, 30, [], [[20, 20, 2]])); // число: то же без круга
    let lf = liveFogNew(inp, 1);
    expect([lf.count, lf.sides]).toEqual([Array.from(bare.count), Array.from(bare.sides)]);
    const steps = [{ x: fx, y: fy, r: 3, n: 0 }, { x: fx, y: fy, r: 4, n: 0 }, { x: fx, y: fy, r: 4, n: 1 }, { x: fx, y: fy, r: 4, n: 0 }, { x: ex, y: ey, r: 3, n: 0 }]; // число: смены круга
    steps.forEach((e, k) => {
      (inp as { eyes?: readonly unknown[] }).eyes = [e];
      lf = fogSync(lf, inp, k + 2);
      const v = countFog(inp);
      expect([lf.count, lf.sides], `шаг ${k}`).toEqual([Array.from(v.count), Array.from(v.sides)]);
      if (!e.n) expect(lf.sides, `шаг ${k}: без круга`).toEqual(Array.from(bare.sides));
    });
  });
});

describe('проход по туману: что меняет «основу» живого тумана (baseKey), круг Nature1 сдвинут по x / сменил радиус, лес у края', () => {
  it('круг Nature1 на том же месте списка сдвинут только по x или сменил только радиус — снят и поставлен заново (счётчики = счёту с нуля)', () => {
    const [ax, ay] = manAt(10, 14), [bx] = manAt(14, 14); // число: клетки круга до и после
    const inp = inpOf(30, 30, [], [[20, 20, 2]], [{ x: ax, y: ay, r: 3, n: 1 }]); // число: свой у (20,20), круг Nature1
    let lf = liveFogNew(inp, 1);
    for (const [k, e] of [{ x: bx, y: ay, r: 3, n: 1 }, { x: bx, y: ay, r: 5, n: 1 }].entries()) { // число: сдвиг по x, затем радиус 5
      (inp as { eyes?: readonly unknown[] }).eyes = [e];
      lf = fogSync(lf, inp, k + 2);
      expect(lf.count, `шаг ${k}`).toEqual(Array.from(countFog(inp).count));
    }
  });
  it('постройка сменила x или y (тот же тип), сетка — ширину или высоту, обзор построек — другой: счёт заново (владельцы клеток — новые)', () => {
    const mk = () => inpOf(30, 30, [[STORE1, 10, 12]], [[10, 10, 2]]); // число: чужая Store1, свой над ней
    const cases: [string, (i: FogCount) => void][] = [
      ['x', i => { i.province.buildings[0].x = 12; }], // число: новое место
      ['y', i => { i.province.buildings[0].y = 14; }], // число: новое место
      ['w', i => { (i as { grid: unknown }).grid = { w: 32, h: 30 }; }], // число: ширина 32
      ['h', i => { (i as { grid: unknown }).grid = { w: 30, h: 32 }; }], // число: высота 32
      ['обзор', i => { (i as { buildingVision: number }).buildingVision = FOG_BUILDING_VISION + 2; }], // число: другой обзор
    ];
    for (const [name, change] of cases) {
      const inp = mk(), lf = liveFogNew(inp, 1);
      change(inp);
      const again = fogSync(lf, inp, 2);
      expect(again, name).not.toBe(lf);
      const v = countFog(inp);
      expect([again.count, again.owner], name).toEqual([Array.from(v.count), Array.from(v.owner)]);
    }
  });
  it('лес в клетке x = 0 и в строке y = 0 — радиус по лесу (Man_UpdateVision: клетка в сетке, байт [0] = 3)', () => {
    const f = field(30, 30); // число: поле 30×30
    const p = f.s.save.game.realm.provinces.items[f.province], g = f.s.save.game;
    const inForest = Math.max(1, Math.trunc((8 * f.params.VRADIUS_PERCENT_IN_FOREST) / 100)); // число: обзор 8, проценты
    expect(inForest).toBeLessThan(8); // число: лес уменьшает
    for (const [cx, cy] of [[0, 10], [5, 0]] as const) { // число: клетки у левого и верхнего края
      setCell(f, cx, cy, FOREST);
      const [x, y] = manAt(cx, cy), m = put(f, 'Swordsman', x, y, g.playerTribe);
      m.visionBase = 8; // число: обзор
      expect(fogInput(f.s, p, f.t, f.params, g.playerTribe).radius(m), `(${cx},${cy})`).toBe(inForest);
    }
  });
});
