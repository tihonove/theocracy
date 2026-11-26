// Анимации построек (этап 25): таблицы классов и включение слоёв — по коду, stages/25-animations/out/anim.md §3
// (cBuilding::vslot6 0x81b2f20, vslot61 0x81b5b50, Prod/MineBuilding vslot62, FUN_081b20f0). Сверка с памятью и кадрами
// эталона (h25, k25) — anim-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import type { Building } from '../src/core/index.ts';
import { BLD_ANIM_CLASSES, MASTER_BY_RESOURCE } from '../src/view/province/anim-tables.gen.ts';
import { buildingImagePos, layerEnabled, layerInWindow, layerMode, portPhase } from '../src/view/province/index.ts';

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
  it('Farm2/Farm3: ресурс и мастер — из cBldReg_<класс> (ProdBuilding_SetProduction(…, 0, 0xf))', () => {
    expect([BLD_ANIM_CLASSES[21]!.resource, BLD_ANIM_CLASSES[21]!.master, BLD_ANIM_CLASSES[22]!.resource]).toEqual([0, 15, 0]);
    const f = bld(21, { workers: [1] }); f.assignedMen[15] = 1; // Farm2: группа 4 = слои 8…12
    expect([8, 9].map(k => layerEnabled(f, k, castes({ 1: 15 })))).toEqual([true, false]);
  });
  it('снос (+0xb9 = unkB9) — vslot61 0x81b5b50 ложь', () => {
    const f = bld(0, { workers: [1], unkB9: 1 }); f.assignedMen[15] = 1;
    expect(layerEnabled(f, 6, castes({ 1: 15 }))).toBe(false);
  });
});

describe('свои vslot6 классов (out/anim.md §3)', () => {
  const SL = 25, BU = 8; // раб, строитель
  it('таблицы: extraAnimGroupLen +0x230, слои шахт +0x190, educateForever +0x22c, vslot44, корм vslot67 — генератор', () => {
    const C = (t: number) => BLD_ANIM_CLASSES[t]!;
    expect([9, 30, 31, 19, 23, 24].map(t => C(t).extra)).toEqual([[3, 3, 3, 0, 0], [5, 5, 6, 0, 0], [5, 5, 5, 0, 0], [1, 1, 1, 0, 0], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1]]);
    for (const t of [9, 30, 31, 19, 23, 24]) expect(C(t).groups.reduce((a, v) => a + v, 0) + C(t).extra.reduce((a, v) => a + v, 0)).toBe(C(t).layers.length);
    expect([3, 14, 15].map(t => C(t).mineFirst)).toEqual([0, 1, 1]);
    expect([9, 19, 38, 8, 12, 13].map(t => C(t).forever)).toEqual([1, 1, 1, 1, 1, 0]);
    expect([13, 34, 44, 0].map(t => C(t).v44)).toEqual([1, 1, 1, 0]);
    expect([8, 12].map(t => C(t).food)).toEqual([1, 0]); // логово ягуаров — мясо, ламы — кукуруза
  });
  it('казарма Barrack1 0x82dc9a0: стадии 0/1 — как общий; стадия 2 — группа по обучаемой касте (6, 0x1a, 1), vslot61 = школа', () => {
    expect(layerEnabled(bld(9, { stage: 0, workers: [1, 2, 3] }), 1, castes({ 1: SL, 2: BU, 3: SL }))).toBe(true);
    const b = bld(9, { workers: [1, 2], school: { learnTimer: 0, educatedCaste: 0x1a, educateCount: 0 } });
    const c = castes({ 1: SL, 2: SL });
    expect(layerEnabled(b, 9, c)).toBe(false); // vslot62 школы: раб не назначен
    b.assignedMen[SL] = 1; // educateForever = 1 (cBldReg_Barrack1)
    // слои: 0…5 — группы 0, 1; 6…8 — Archer, 9…11 — Swordsman, 12…14 — Spearman
    expect([6, 9, 10, 11, 12].map(k => layerEnabled(b, k, c))).toEqual([false, true, true, false, false]);
    b.school!.educatedCaste = 1;
    expect([9, 12, 13].map(k => layerEnabled(b, k, c))).toEqual([false, true, true]);
    b.school!.educatedCaste = 15; // нет в ветках
    expect([6, 9, 12].map(k => layerEnabled(b, k, c))).toEqual([false, false, false]);
  });
  it('Barracka1 0x82e3130: extra 5/5/6; School1 0x82de580: Farmer/Miner/Woodc; School2 0x82dfc80: ещё Builder, Kezmuves', () => {
    const a = bld(30, { workers: [1], school: { learnTimer: 0, educatedCaste: 1, educateCount: 0 } }); a.assignedMen[SL] = 1;
    expect([18, 19, 24].map(k => layerEnabled(a, k, castes({ 1: SL })))).toEqual([false, true, false]); // 6+3+5+5 = 19
    const s = bld(19, { workers: [1], school: { learnTimer: 0, educatedCaste: 0x13, educateCount: 0 } }); s.assignedMen[SL] = 1;
    expect([5, 6, 7].map(k => layerEnabled(s, k, castes({ 1: SL })))).toEqual([false, false, true]); // 3+2: Farmer 5, Miner 6, Woodc 7
    const s2 = bld(23, { workers: [1], school: { learnTimer: 0, educatedCaste: 0xe, educateCount: 0 } }); s2.assignedMen[SL] = 1;
    expect([10, 11].map(k => layerEnabled(s2, k, castes({ 1: SL })))).toEqual([false, true]); // 4+3+1+1+1+1 = 11 — Kezmuves
    s2.school!.educatedCaste = 8;
    expect(layerEnabled(s2, 10, castes({ 1: SL }))).toBe(true);
    expect(layerEnabled(s2, 10, castes({}))).toBe(false); // нет раба внутри
  });
  it('шахты 0x827d4b0/0x8285370/0x8286090: стадии 0/1; слои < +0x190 — всегда; дальше номер слоя < рабов + 2·рудокопов внутри', () => {
    const j = bld(14, { stage: 0 }); // JadeMine: +0x190 = 1 — слой 0 (jade.spn) всегда
    expect([0, 1].map(k => layerEnabled(j, k, castes({})))).toEqual([true, false]);
    j.workers = [1];
    expect([1, 2].map(k => layerEnabled(j, k, castes({ 1: 0x14 })))).toEqual([true, false]); // 1 < 0 + 1 + 1 (мастер — тоже 0x14)
    const q = bld(3, { stage: 0, workers: [1] }); // Quarry: +0x190 = 0
    expect([0, 1].map(k => layerEnabled(q, k, castes({ 1: SL })))).toEqual([true, false]);
    expect(layerEnabled(bld(14, { stage: 2 }), 0, castes({}))).toBe(false); // стадия 2 — ничего
  });
  it('Bossbld 0x82900e0: как общий; стадии 0/1 считают и мастеров (у дворца 0); группа 4 — vslot61 школы и раб внутри', () => {
    const b = bld(38, { workers: [1] });
    expect(layerEnabled(b, 14, castes({ 1: SL }))).toBe(false);
    b.assignedMen[SL] = 1;
    expect(layerEnabled(b, 14, castes({ 1: SL }))).toBe(true);
    expect(layerEnabled({ ...b, upgraded: 1 }, 13, castes({}))).toBe(false); // k = 15 у дворца не бывает (слоёв 15)
  });
  it('Scroll 0x82e7b60 — внутри хоть кто-то; Ring 0x8296090, Vampire 0x82e8390 — всегда; Tent, RoadStone, Mhut — слоёв нет', () => {
    expect([layerEnabled(bld(46), 0, castes({})), layerEnabled(bld(46, { workers: [3] }), 0, castes({}))]).toEqual([false, true]);
    expect([layerEnabled(bld(57), 0, castes({})), layerEnabled(bld(51), 1, castes({}))]).toEqual([true, true]);
    expect([47, 48, 49, 50, 52].map(t => BLD_ANIM_CLASSES[t]!.layers.length)).toEqual([0, 0, 0, 0, 0]);
  });
  it('vslot62: пирамида — sacrificing (unk230) и vslot44 = 1; логово — назначена обучаемая каста и корм в провинции; оружейная', () => {
    const p = bld(13, { pyramid: { unk230: 0, victimsLeft: [], manaPerVictim: [], tail: [] } }); // PyramidA1: группа 4 = 14…16
    expect(layerEnabled(p, 14, castes({}))).toBe(false);
    p.pyramid!.unk230 = 1;
    expect([14, 16].map(k => layerEnabled(p, k, castes({})))).toEqual([true, true]); // vslot44 = 1
    const jl = bld(8, { workers: [1], school: { learnTimer: 0, educatedCaste: 29, educateCount: 0 } }); jl.assignedMen[29] = 1;
    const env = (meat: number) => ({ stock: [0, meat, 0, 0, 0, 0, 0], woodPerItem: 200 });
    expect(layerEnabled(jl, 4, castes({ 1: 29 }))).toBeNull(); // без запаса провинции — не решается
    expect([0, 5].map(m => layerEnabled(jl, 4, castes({ 1: 29 }), env(m)))).toEqual([false, true]);
    const ar = bld(6, { workers: [1], armoury: [0, 0, 1, 0] }); ar.assignedMen[SL] = 1; // группа 4 = 8, 9
    const wood = (w: number) => ({ stock: [0, 0, w, 0, 0, 0, 0], woodPerItem: 200 });
    expect([layerEnabled(ar, 8, castes({ 1: SL }), wood(0)), layerEnabled(ar, 8, castes({ 1: SL }), wood(3))]).toEqual([false, true]);
    expect(layerEnabled({ ...ar, armoury: [0, 200, 1, 0] }, 8, castes({ 1: SL }), wood(3))).toBe(false); // дерево на изделие истрачено
  });
});

describe('ветка +0x84 (FUN_081b20f0): режим и пауза слоя — байты +0/+1/+7 из конструкторов (генератор)', () => {
  it('золото/нефрит — слой 0 сложением своей палитрой (✅ m22); огонь и дым пирамид — сложением; Vampire слой 1 — пауза 20', () => {
    expect([15, 14].map(t => layerMode(BLD_ANIM_CLASSES[t]!, 0))).toEqual([{ add: true, pause: 0 }, { add: true, pause: 0 }]);
    expect(layerMode(BLD_ANIM_CLASSES[15]!, 1)).toEqual({ add: false, pause: 0 });
    expect([12, 13, 14].map(k => layerMode(BLD_ANIM_CLASSES[13]!, k).add)).toEqual([true, true, false]); // PyramidA1: fust, fust, soul
    expect(layerMode(BLD_ANIM_CLASSES[51]!, 1)).toEqual({ add: true, pause: 20 });
    expect(layerMode(BLD_ANIM_CLASSES[6]!, 0)).toEqual({ add: false, pause: 0 }); // Armourer: +0x84 = 0 — байты не читаются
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
