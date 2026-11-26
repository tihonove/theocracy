// Анимации построек (этап 25): таблицы классов и включение слоёв — по коду, stages/25-animations/out/anim.md §3
// (cBuilding::vslot6 0x81b2f20, vslot61 0x81b5b50, Prod/MineBuilding vslot62, FUN_081b20f0). Сверка с памятью и кадрами
// эталона (h25, k25) — anim-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import type { Building } from '../src/core/index.ts';
import { BLD_ANIM_CLASSES, MASTER_BY_RESOURCE } from '../src/view/province/anim-tables.gen.ts';
import { buildingImagePos, layerEnabled, layerInWindow, portPhase } from '../src/view/province/index.ts';

const bld = (type: number, o: Partial<Building> = {}): Building => ({
  type, index: 500, tribe: 0, x: 50, y: 60, w: 3, h: 4, stage: 2, unkC: 0, unk19: 0, stock: [], needLeft: [],
  assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 0, menInside: 0, workers: [],
  underConstruction: 0, unkB9: 0, ...o,
}) as Building;
const castes = (m: Record<number, number>) => (i: number) => m[i];

describe('таблицы классов (anim-tables.gen.ts, gen_anim_tables.py)', () => {
  it('animGroupLen (+0x7a) — конструкторы классов; совпадает с памятью эталона (h25/k25) у 9 типов', () => {
    const g = (t: number) => BLD_ANIM_CLASSES[t]!.groups;
    expect([g(0), g(1), g(3), g(7), g(9), g(11), g(17), g(18), g(38)]).toEqual([
      [4, 2, 0, 0, 4], [3, 2, 0, 0, 0], [5, 0, 0, 0, 0], [3, 2, 0, 0, 4], [4, 2, 0, 0, 0], [3, 2, 0, 0, 4], [2, 2, 0, 0, 3], [2, 2, 0, 0, 0], [10, 4, 0, 0, 1]]);
  });
  it('слои: файл и место (+0xb, +0xf) — у Hut = память эталона (постройка 629/464)', () => {
    expect(BLD_ANIM_CLASSES[17]!.layers.slice(0, 2)).toEqual([['data/bldanims/spn/csak1.spn', 65, 80], ['data/bldanims/spn/csak2.spn', 114, 96]]);
    expect(BLD_ANIM_CLASSES[17]!.layers[4]).toEqual(['data/bldanims/spn/fu.spn', 93, 119]);
    expect(BLD_ANIM_CLASSES[17]!.master).toBe(19);
  });
  it('каста мастера по ресурсу DAT_084c8f62', () => { expect(MASTER_BY_RESOURCE).toEqual([15, 15, 19, 20, 20, 20, 14]); });
});

describe('включение слоя (cBuilding::vslot6 0x81b2f20)', () => {
  it('стадия 0: слой k группы 0 — 2k < строителей (25) + рабов (8) внутри', () => {
    const b = bld(17, { stage: 0, underConstruction: 1, workers: [1, 2, 3] });
    const c = castes({ 1: 25, 2: 8, 3: 25 });
    expect([0, 1, 2].map(k => layerEnabled(b, k, c))).toEqual([true, true, false]); // 0 < 3, 2 < 3, k = 2 — уже группа 1
  });
  it('стадия 1: слой k группы 1 — 2(k − g0) < строителей', () => {
    const b = bld(0, { stage: 1, workers: [1] }), c = castes({ 1: 25 });
    expect([3, 4, 5].map(k => layerEnabled(b, k, c))).toEqual([false, true, false]);
  });
  it('стадия 2: группы 2 и 3 — всегда; группа 4 — vslot61 и (мастер + строитель) внутри', () => {
    const p = bld(13, { stage: 2 }); // PyramidA1: [8, 4, 2, 0, 3] — группа 2 = слои 12, 13
    expect([12, 13].map(k => layerEnabled(p, k, castes({})))).toEqual([true, true]);
    const farm = bld(0, { workers: [7] }); // Farm1: группа 4 = слои 6…9; ресурс 0 → мастер 15
    expect(layerEnabled(farm, 6, castes({ 7: 15 }))).toBe(false); // vslot61: Prod vslot62 — никто не назначен
    farm.assignedMen[15] = 1;
    expect([6, 7].map(k => layerEnabled(farm, k, castes({ 7: 15 })))).toEqual([true, false]);
    expect(layerEnabled(farm, 6, castes({ 7: 25 }))).toBe(true); // строитель внутри тоже считается
    expect(layerEnabled(farm, 6, castes({}))).toBe(false);
  });
  it('классы со своим vslot6 (казармы, школы, шахты…) — не перенесены: null', () => {
    expect(layerEnabled(bld(9), 0, castes({}))).toBeNull(); // Barrack1 0x82dc9a0
    expect(layerEnabled(bld(3), 0, castes({}))).toBeNull(); // Quarry 0x827d4b0
  });
});

describe('фаза и окно (FUN_081b20f0)', () => {
  it('фаза порта: счётчик = кадров провинции, сдвиг = номер постройки ❓', () => {
    expect(portPhase(40)(bld(0, { index: 629 }), 0, 0)).toEqual({ counter: 40, shift: 629 });
  });
  it('счётчик растёт, если «место слоя + размер постройки» задевает окно', () => {
    const b = bld(17), p = buildingImagePos(b), win = { x: 0, y: 30, w: 800, h: 546 };
    expect(layerInWindow(b, 0, { x: p.x + 65 - 799, y: p.y }, win)).toBe(true);
    expect(layerInWindow(b, 0, { x: p.x + 65 - 800, y: p.y }, win)).toBe(false);
  });
});
