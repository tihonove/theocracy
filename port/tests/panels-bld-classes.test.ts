// Подпанели классов постройки (этап 14, кусок А4): выбор подпанели FUN_080f9120 (0x80f9120), кнопки базы
// cVOBldSuper::vslot6 (0x80e41e0) и наследников, школа cVOBldSchool (0x80eb370 / vslot6 0x80ec5f0), стройка cVOBldConstr
// (FUN_080e8af0 / vslot2 0x80ead70), склад cVOBldStore (0x80e66f0 / vslot2 0x80e8440), производство cVOBldProducer
// (0x80e4570), ювелирная cVOBldProcessor (0x80e4ec0); касты MIB FUN_080e16f0. Кадры — tests/panels-bld-frames.test.ts.
import { describe, expect, it } from 'vitest';
import { defaultParams, type Building, type Command } from '../src/core/index.ts';
import {
  BLD_PANEL, constrRatio, mibPairSlots, panelAction, panelUiIdle, SCHOOL_RADIOS, STUB_VALUES, subPanelsOf, type Element, type PanelCtx,
} from '../src/view/panels/index.ts';
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const bld = (type: number, o: Partial<Building> = {}): Building => ({ type, index: 7, tribe: 0, workers: [], assignedMen: new Array(42).fill(0), stock: [1, 2, 3, 4, 5, 6, 7],
  needLeft: new Array(7).fill(0), capacity: 100, underConstruction: 0, unkB9: 0, school: { learnTimer: 0, educatedCaste: 0xf, educateCount: 0 }, ...o } as unknown as Building);
const ctx = (b: Building, others: Building[] = [], men: unknown[] = []): PanelCtx => {
  const res = { has: () => true, image: () => ({ width: 10, height: 10, pal: new Uint16Array(256), pixels: new Uint8Array(100) }), str: (k: string) => k, font: () => ({}) };
  return { state: { save: { game: { realm: { provinces: { items: [{ men, buildings: [b, ...others], enterPositions: [] }] } } } } } as never,
    province: 0, tribe: 0, res: res as never, values: STUB_VALUES, params: defaultParams(), ui: { ...panelUiIdle(), selectedBuilding: b.index } };
};
const ids = (els: Element[]) => els.filter(e => e.kind === 'button').map(e => (e as { id: string }).id);

describe('выбор подпанели (FUN_080f9120)', () => {
  it('по слотам vtable: производство, ювелирная, склад, школа/казарма, дворец, особые, стройка, снос', () => {
    expect(subPanelsOf(bld(T('Hut')))).toEqual(['producer']);
    expect(subPanelsOf(bld(T('Quarry')))).toEqual(['producer']);
    expect(subPanelsOf(bld(T('Goldsmith1')))).toEqual(['processor']);
    expect(subPanelsOf(bld(T('Mstore')))).toEqual(['store']);
    expect(subPanelsOf(bld(T('School3')))).toEqual(['school']);
    expect(subPanelsOf(bld(T('Barrack1')))).toEqual(['school']);
    expect(subPanelsOf(bld(T('Bossbld')))).toEqual(['palace']);
    expect(subPanelsOf(bld(T('Hosp1')))).toEqual(['hosp']);
    expect(subPanelsOf(bld(T('PyramidA1')))).toEqual(['pyramid']);
    expect(subPanelsOf(bld(T('Armourer')))).toEqual(['hweap']);
    expect(subPanelsOf(bld(T('Blacksmith')))).toEqual(['weap']);
    expect(subPanelsOf(bld(T('Lamal')))).toEqual(['animal']);
    expect(subPanelsOf(bld(T('Mhut1')))).toEqual(['super']);
    expect(subPanelsOf(bld(T('Monsta')))).toEqual(['super', 'monsta']);
    expect(subPanelsOf(bld(T('Scroll')))).toEqual(['super', 'scroll']);
    expect(subPanelsOf(bld(T('Tent')))).toEqual(['men']);
    expect(subPanelsOf(bld(T('Hut'), { underConstruction: 1 }))).toEqual(['constr']);
    expect(subPanelsOf(bld(T('Hut'), { unkB9: 1 }))).toEqual([]);
  });
});

describe('кнопки базы (vslot6 подпанелей)', () => {
  it('склад — только снос; производство/школа — tkhg, если внутри кто-то есть; шахта и особые — без сноса', () => {
    expect(ids(BLD_PANEL.elements(ctx(bld(T('Mstore'), { workers: [1] }))))).toEqual(['bld-demolish']);
    expect(ids(BLD_PANEL.elements(ctx(bld(T('Hut')))))).toEqual(expect.arrayContaining(['bld-demolish']));
    expect(ids(BLD_PANEL.elements(ctx(bld(T('Hut'), { workers: [1] }))))).toEqual(expect.arrayContaining(['bld-tkhg', 'bld-demolish']));
    expect(ids(BLD_PANEL.elements(ctx(bld(T('Quarry')))))).not.toContain('bld-demolish');
    expect(ids(BLD_PANEL.elements(ctx(bld(T('Mhut1')))))).not.toContain('bld-demolish');
  });
  it('чужие в провинции (hostilesPresent) — сноса нет', () => {
    const man = (tribe: number) => ({ tribe, index: tribe + 1, cur: [100, 0, 0, 0], doing: 0 }); // живые: этап 100 — враг только живой (FUN_081d7e40)
    const men: unknown[] = [{ groups: [], singles: [man(0)] }, { groups: [], singles: [man(1)] }];
    expect(ids(BLD_PANEL.elements(ctx(bld(T('Hut')), [], men)))).not.toContain('bld-demolish');
  });
  it('tkhg → leaveBuilding, dem → demolish (команды-заготовки)', () => {
    const c = ctx(bld(T('Hut'), { workers: [1] }));
    expect(panelAction(BLD_PANEL, c, 'bld-tkhg')?.command).toEqual({ type: 'leaveBuilding', tribe: 0, province: 0, building: 7 } satisfies Command);
    expect(panelAction(BLD_PANEL, c, 'bld-demolish')?.command).toMatchObject({ type: 'demolish', building: 7 });
  });
});

describe('школа и казарма (cVOBldSchool)', () => {
  it('радио только у School3 (0x18) и Barracka1 (0x1e); каста кнопки — Notify 0xe0', () => {
    expect(Object.keys(SCHOOL_RADIOS).map(Number)).toEqual([0x18, 0x1e]);
    expect(SCHOOL_RADIOS[0x18]!.map(r => r[2])).toEqual([0x13, 0x14, 0xf, 0xe, 8]);
    expect(SCHOOL_RADIOS[0x1e]!.map(r => r[2])).toEqual([0x1a, 1, 6]);
    expect(ids(BLD_PANEL.elements(ctx(bld(T('School1')))))).not.toContain('bld-edu-15');
    const c = ctx(bld(T('School3')));
    expect(panelAction(BLD_PANEL, c, 'bld-edu-8')?.command).toEqual({ type: 'setEducation', tribe: 0, province: 0, building: 7, caste: 8 });
  });
  it('казарма: лучник недоступен без готового Blacksmith в провинции (FUN_081ecad0(…, 5, 1))', () => {
    const archer = (others: Building[]) => (BLD_PANEL.elements(ctx(bld(T('Barracka1')), others)).find(e => e.kind === 'button' && e.id === 'bld-edu-6') as { disabled?: () => boolean }).disabled?.() ?? false;
    expect(archer([])).toBe(true);
    expect(archer([bld(T('Blacksmith'), { index: 9 })])).toBe(false);
    expect(archer([bld(T('Blacksmith'), { index: 9, underConstruction: 1 })])).toBe(true);
  });
});

describe('стройка, MIB', () => {
  it('доля полосы (cVOBldConstr::vslot2): (цена − needLeft)/цена, needLeft ≤ цены (FUN_081be530)', () => {
    expect(constrRatio(0, 5)).toBe(0);
    expect(constrRatio(10, 10)).toBe(0);
    expect(constrRatio(10, 4)).toBeCloseTo(0.6);
    expect(constrRatio(10, 20)).toBe(0);
    expect(constrRatio(10, 0)).toBe(1);
  });
  it('числа рабов «всегда парой» (FUN_081b7870): стройка, производящие, ювелирная; не у школ и складов', () => {
    expect(mibPairSlots(bld(T('Hut')), [0x13, 0x2a, 0x19])).toEqual([false, false, true]);
    expect(mibPairSlots(bld(T('Goldsmith1')), [0xe, 0x2a, 0x19])).toEqual([false, false, true]);
    expect(mibPairSlots(bld(T('School3')), [0x2a, 0x2a, 0x19])).toEqual([false, false, false]);
    expect(mibPairSlots(bld(T('Hut'), { underConstruction: 1 }), [8, 0x2a, 0x19])).toEqual([false, false, true]);
  });
});

describe('кнопки подпанелей → команды в такте (критерий 11)', () => {
  it('школа: радио → setEducation; tkhg → leaveBuilding; dem → окно → Return (Yes) → demolish; партия не меняется', async () => {
    const { AppSession } = await import('../src/app/session.ts');
    const { diskFiles } = await import('../src/platform/node/disk.ts');
    const { saveGame } = await import('../src/core/index.ts');
    const { panelRegions, SIDE_RECT } = await import('../src/view/panels/index.ts');
    const app = await AppSession.open(diskFiles());
    const click = (p: { x: number; y: number }) => {
      app.input({ kind: 'move', ...p }); app.tick(0);
      app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
      app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
    };
    click((r => ({ x: r.x + 5, y: r.y + 5 }))(app.lay.menu.buttons.find((b: { id: string }) => b.id === 'single')!.rect));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Enter — Ok заставки
    await app.settled(); app.tick(0);
    click({ x: 320, y: 282 }); // храм (targets.json panels-new) — выделен, боковая панель показывает постройку
    // храм становится School3 (тип 24; поля школы есть и у Bossbld) с человеком внутри — подпанель cVOBldSchool
    const p = app.game!.state.save.game.realm.provinces.items[0x19]!; // число: провинция 25
    const b = p.buildings.find(x => x.index === app.panelCtx()!.ui.selectedBuilding)!;
    b.type = T('School3'); b.workers = [p.men[0]!.singles[0]?.index ?? 1];
    const before = saveGame(app.game!.state);
    const c = app.panelCtx()!;
    const r = (id: string) => { const x = panelRegions(BLD_PANEL, c).find(q => q.id === id)!.rect; return { x: x.x + 3, y: x.y + 3 }; }; // число: внутри кнопки
    expect(r('bld-tkhg')).toEqual({ x: SIDE_RECT.x + 7 + 3, y: SIDE_RECT.y + 0x1f5 + 3 });
    click(r('bld-edu-8')); click(r('bld-tkhg')); click(r('bld-demolish'));
    expect(app.shell.windows?.confirm?.kind).toBe('demolish'); // cConfirmVO (cVOBldPanel::Notify 0xc3)
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Return — Yes окна
    app.tick(100_000);
    const got = app.log.filter((e): e is Extract<typeof e, { type: 'unhandled' }> => e.type === 'unhandled').map(e => (e as { command: Command }).command.type);
    expect(got).toEqual(expect.arrayContaining(['setEducation', 'leaveBuilding', 'demolish']));
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
});
