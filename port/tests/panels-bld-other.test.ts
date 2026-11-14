// Числа подпанелей Hosp / Weap / HWeap / Animal из состояния (этап 14, кусок А6): полосы здоровья cVOBldHosp::vslot2
// 0x80ef9a0 и cVOBldWeap::vslot2 0x80f3720 (касты — FUN_080e3ab0 +0x348 / +0x358), счёт воинов (cVOBldWeap::vslot2),
// числа и картинка рецепта оружейной (cVOBldHWeap::vslot2 0x80f2be0, vslot1 0x80f2040; cArmouryBuilding::vslot62
// 0x81bccf0), число лам (cVOBldAnimal::vslot2 0x80f4e60), полоса cVOGadgetValueLine::Paint 0x8172840. Кадры —
// tests/panels-bld-frames.test.ts (Hosp 889, Blacksmith 919, Armourer 921, логова 922 — 100 % без масок).
import { describe, expect, it } from 'vitest';
import { defaultParams, type Building, type Man } from '../src/core/index.ts';
import { createFrame, frameToRgba } from '../src/view/index.ts';
import { bldValueRects, BLD_PANEL, panelUiIdle, STUB_VALUES, type PanelCtx } from '../src/view/panels/index.ts';
import { ARMY_CASTES, CITIZEN_CASTES, healthSum, hweapNumbers, hweapPics, valueLine, weapCounts } from '../src/view/panels/province/bld-other.ts';
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
let idx = 100;
const man = (caste: number, o: Partial<Man> = {}): Man => ({ caste, index: idx++, tribe: 0, cur: [10, 0, 0, 0], max: [20, 0, 0, 0], doing: 0, cargo: new Array(7).fill(0), ...o } as unknown as Man);
const bld = (type: number, o: Partial<Building> = {}): Building => ({ type, index: 7, tribe: 0, workers: [], assignedMen: new Array(42).fill(0), stock: new Array(7).fill(0),
  needLeft: new Array(7).fill(0), capacity: 100, underConstruction: 0, unkB9: 0, school: { learnTimer: 0, educatedCaste: 0x2a, educateCount: 0 }, ...o } as unknown as Building);
const ctx = (b: Building, men: { groups?: { leader: Man; members: Man[] }[]; singles?: Man[] } = {}, others: Building[] = []): PanelCtx => {
  const res = { has: () => true, image: () => ({ width: 10, height: 10, pal: new Uint16Array(256), pixels: new Uint8Array(100) }), str: (k: string) => k, font: () => ({}) };
  return { state: { save: { game: { realm: { provinces: { items: [{ men: [{ groups: men.groups ?? [], singles: men.singles ?? [] }], buildings: [b, ...others], enterPositions: [] }] } } } } } as never,
    province: 0, tribe: 0, res: res as never, values: STUB_VALUES, params: defaultParams(), ui: { ...panelUiIdle(), selectedBuilding: b.index } };
};

describe('полосы здоровья (cVOBldHosp::vslot2 0x80ef9a0)', () => {
  it('Σ HP / Σ max HP по кастам войска и жителей; лидеры, подчинённые, одиночки; мёртвые и действия 2 / 10 не считаются', () => {
    const lead = man(0xa, { cur: [5, 0, 0, 0], max: [8, 0, 0, 0] });
    const c = ctx(bld(T('Hosp1')), {
      groups: [{ leader: lead, members: [man(1), man(0x1a, { cur: [0, 0, 0, 0] })] }],
      singles: [man(6, { doing: 2 }), man(6, { doing: 10 }), man(0xf, { cur: [3, 0, 0, 0], max: [4, 0, 0, 0] }), man(0x19), man(5)],
    });
    expect(healthSum(c, ARMY_CASTES)).toEqual([15, 28]); // Comm1 (5/8) + копейщик (10/20); мечник мёртв, лучники — действия 2 и 10
    expect(healthSum(c, CITIZEN_CASTES)).toEqual([13, 24]); // крестьянин 3/4 + раб 10/20; MitemObj (5) — ни там ни там
  });
  it('другие племена не считаются', () => {
    const c = ctx(bld(T('Hosp1')));
    (c.state.save.game.realm.provinces.items[0]!.men as unknown[]).push({ groups: [], singles: [man(1, { tribe: 1 })] });
    expect(healthSum(c, ARMY_CASTES)).toEqual([0, 0]);
  });
});

describe('воины по кастам (cVOBldWeap::vslot2 0x80f3720)', () => {
  it('мечники / копейщики / лучники — подчинённые и одиночки (лидер не считается); герои — все', () => {
    const c = ctx(bld(T('Blacksmith')), {
      groups: [{ leader: man(0x1a), members: [man(0x1a), man(1), man(0x22)] }, { leader: man(0x21), members: [man(6, { cur: [0, 0, 0, 0] })] }],
      singles: [man(6), man(0x23), man(1, { doing: 10 })],
    });
    expect(weapCounts(c)).toEqual([1, 1, 1, 3]);
  });
});

describe('оружейная (cVOBldHWeap::vslot2 0x80f2be0, vslot1 0x80f2040)', () => {
  const p = defaultParams();
  const arm = (slavesUsed: number, woodUsed: number, slaves: number, wood: number) => {
    const assignedMen = new Array(42).fill(0); assignedMen[25] = slaves;
    const b = bld(T('Armourer'), { armoury: [slavesUsed, woodUsed, 1, 0], assignedMen });
    const store = bld(T('Store1'), { index: 8, stock: [0, 0, wood, 0, 0, 0, 0] });
    return hweapNumbers(ctx(b, {}, [store]), b);
  };
  it('рабов нужно = (на изделие − ушло) − назначено, не меньше 0; дерева = на изделие − взято; дерево провинции; работает', () => {
    expect(arm(0, 0, 0, 0)).toEqual({ slavesNeeded: p.H_ARMOURER_SLAVE_IN_CATAPULT, woodLeft: p.H_ARMOURER_WoodToCatapult, provinceWood: 0, working: 0, assigned: 0 });
    expect(arm(1, 3, 1, 9)).toMatchObject({ slavesNeeded: p.H_ARMOURER_SLAVE_IN_CATAPULT - 2, woodLeft: p.H_ARMOURER_WoodToCatapult - 3, provinceWood: 9, working: 1 });
    expect(arm(0, 0, 99, 9).slavesNeeded).toBe(0);
  });
  it('картинка рецепта: w4 / w2 / w3 / w1 по условиям vslot1', () => {
    const pic = (n: Parameters<typeof hweapPics>[0]) => hweapPics(n).map(s => s.slice(-6));
    const n = (woodLeft: number, provinceWood: number, assigned: number, slavesNeeded = 0) => ({ woodLeft, provinceWood, assigned, slavesNeeded, working: 0 });
    expect(pic(n(5, 0, 0))).toEqual(['w4.raw']);
    expect(pic(n(5, 0, 2))).toEqual(['w2.raw']);
    expect(pic(n(5, 3, 0))).toEqual(['w3.raw']);
    expect(pic(n(5, 3, 2))).toEqual(['w1.raw']);
    expect(pic(n(0, 0, 1, 3))).toEqual(['w3.raw']);
    expect(pic(n(0, 0, 3, 3))).toEqual(['w1.raw']);
  });
});

describe('подпанели без масок todo (кусок А6)', () => {
  it('Hosp, Weap, HWeap, Animal — ни одного поля todo:', () => {
    for (const t of ['Hosp1', 'Hosp2', 'Hosp3', 'Blacksmith', 'Armourer', 'Lamal', 'Jaguarlair']) {
      const c = ctx(bld(T(t)));
      expect(bldValueRects(c).filter(v => v.name.startsWith('todo:')), t).toEqual([]);
    }
  });
  it('логово: число лам внутри (каста 0x1c) рисуется до MIB', () => {
    const lama = man(0x1c), b = bld(T('Lamal'), { workers: [lama.index] });
    const c = ctx(b, { singles: [lama] });
    const els = BLD_PANEL.elements(c);
    const icon = els.findIndex(e => e.kind === 'custom' && (e.files?.(c) ?? []).some(f => f.endsWith('likon.raw')));
    const mib = els.findIndex(e => e.kind === 'image' && e.img.endsWith('embk.raw'));
    expect(icon).toBeGreaterThanOrEqual(0);
    expect(icon).toBeLessThan(mib);
  });
});

describe('cVOGadgetValueLine::Paint 0x8172840', () => {
  it('длина trunc(len · v / max), три строки: цвет·LIGHT, цвет, цвет·SHADOW с отсечением дробной части', () => {
    const c = ctx(bld(T('Hosp1')));
    const f = createFrame();
    const e = valueLine({ x: 0, y: 0, len: 0x30, dx: 3, dy: 3, rgb: [0xff, 0x1e, 0x1e] }, () => [1, 3]);
    if (e.kind !== 'custom') throw new Error('custom');
    e.paint(f, c, { x: 0, y: 0 });
    const a = frameToRgba(f), px = (x: number, y: number) => [...a.slice((y * f.width + x) * 4, (y * f.width + x) * 4 + 3)];
    expect(px(3 + 15, 4)).not.toEqual([0, 0, 0]); // 0x30 / 3 = 16 пикс.: 3…18
    expect(px(3 + 16, 4)).toEqual([0, 0, 0]);
    expect(px(3, 5)[0]).toBe(((Math.trunc(0xff * c.params!.SHADOW_INTENSITY) >> 3) << 3) | (Math.trunc(0xff * c.params!.SHADOW_INTENSITY) >> 5));
  });
});

describe('снос с подтверждением (cVOBldPanel::Notify 0x80fab50, сообщение 0xc3 → cConfirmVO BLDTEXT_DemConfirm)', async () => {
  const { windowsFired, windowStack, windowsOpen } = await import('../src/app/panels/windows.ts');
  const { centered } = await import('../src/view/panels/realm/common.ts');
  const cmd = { type: 'demolish', tribe: 0, province: 0x19, building: 7 } as const; // число: провинция 25
  it('окно по центру экрана, текст BLDTEXT_DemConfirm; Yes — команда и закрыть, No — закрыть', () => {
    const w = { confirm: { kind: 'demolish' as const, command: cmd } };
    expect(windowsOpen(w)).toBe(true);
    const top = windowStack(w).at(-1)!;
    expect(top.id).toBe('confirm-demolish');
    expect(top.rect).toMatchObject(centered(0x10a, 0x74)); // число: alap.raw 266×116, MoveToCenter
    expect(windowsFired(w, ['confirm-yes'], null)).toEqual({ state: { confirm: null }, actions: [{ type: 'command', command: cmd }] });
    expect(windowsFired(w, ['confirm-no'], null)).toEqual({ state: { confirm: null }, actions: [] });
    expect(windowsFired(w, ['other'], null).state).toEqual(w);
  });
});
