// Панель выделенной постройки: счётчики шапки cVOBuildingInfo (FUN_080c2ea0 — видимость, vslot2 0x80c34d0 — числа,
// cVOLittleManCounter::vslot1 0x80c2330), подпанель дворца cVOBldPalace (0x80ecb10, vslot6 0x80ed640, vslot1 0x80edb40) с
// блоком cVOBldMIB (FUN_080e16f0) и числом cVOGadgetNumber (vslot1 0x81708b0); выбор подпанели (FUN_080f9120) по таблице
// BLD_CLASSES (vtable cBld_<Тип>, panel_tables.py). Кадры — tests/panels-frames.test.ts (bld, 3 состояния).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { defaultParams, saveGame, type Building, type GameEvent } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import {
  BLD_CLASSES, BLD_PANEL, BOSSBLD, buildingRoom, counterElements, gadgetText, hasGovernor, MASTER_BY_RESOURCE, MIB_SLOTS, mibCastes,
  panelRegions, SCHOOL_CASTE_TEXT, SIDE_RECT, STUB_VALUES, panelUiIdle, type PanelCtx,
} from '../src/view/panels/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

describe('таблицы постройки (panel_tables.py: vtable cBld_<Тип>, .data)', () => {
  it('типов столько же, сколько у загрузчика; дорожные камни без класса', () => {
    expect(BLD_CLASSES.length).toBe(BUILDING_TYPES.length);
    expect(BLD_CLASSES[2]).toBeNull();
  });
  it('классы: шахты, поля (vslot30 = 31 || 35 || 36), хижина, школы, казармы, склады; ресурс производства', () => {
    const t = (n: string) => BLD_CLASSES[BUILDING_TYPES.indexOf(n)]!;
    expect(t('Quarry')).toMatchObject({ mine: 1, resource: 3 });
    expect(t('Farm1')).toMatchObject({ farm: 1, resource: 0 });
    expect(t('Ranch')).toMatchObject({ farm: 1, resource: 1 });
    expect(t('Hut')).toMatchObject({ hut: 1, resource: 2 });
    expect(t('School1')).toMatchObject({ school: 1, resource: 7 });
    expect(t('Barrack1')).toMatchObject({ barrack: 1 });
    expect(t('Store1')).toMatchObject({ store: 1, farm: 0 });
    expect(t('Bossbld')).toMatchObject({ resource: 7, slaveWork: 1, cc: 5, room: 'PALACE_ROOM_FOR_PEOPLE' });
    expect(BLD_CLASSES.filter(x => x?.farm).length).toBe(5);
  });
  it('.data: места значков MIB (DAT_084c9000), мастер по ресурсу (DAT_084c8f62)', () => {
    expect(MIB_SLOTS).toEqual([[0x2c], [0xf, 0x49], [0, 0x2c, 0x58]]);
    expect(MASTER_BY_RESOURCE).toEqual([0xf, 0xf, 0x13, 0x14, 0x14, 0x14, 0xe]);
    expect(SCHOOL_CASTE_TEXT[0x1f]).toBe('BLDTEXT_gspy');
    expect(SCHOOL_CASTE_TEXT[0x20]).toBe('BLDTEXT_gtrader');
  });
});

describe('числа и видимость', () => {
  it('cVOGadgetNumber: −1 → «----»; назначено больше — «внутри(назначено)»', () => {
    expect(gadgetText(-1, 0)).toBe('----');
    expect(gadgetText(0, 0)).toBe('0');
    expect(gadgetText(1, 3)).toBe('1(3)');
    expect(gadgetText(3, 1)).toBe('3');
    expect(gadgetText(2, 2, true)).toBe('2(2)');
  });
  it('MIB (FUN_080e16f0): стройка — строитель и раб; дворец — раб (+ наместник, если внутри); прочие — +0xba типа', () => {
    const b = { type: BOSSBLD, underConstruction: 0, workers: [5] } as unknown as Building;
    const men = new Map([[5, { caste: 7 }]]);
    expect(mibCastes({} as never, b, new Map())).toEqual([0x2a, 0x2a, 0x19]);
    expect(mibCastes({} as never, b, men)).toEqual([7, 0x2a, 0x19]);
    expect(mibCastes({} as never, { ...b, underConstruction: 1 }, men)).toEqual([8, 0x2a, 0x19]);
    expect(mibCastes({} as never, { ...b, type: 0 }, men)).toEqual([0xf, 0x2a, 0x19]); // Farm1: DAT_084cea68
    expect(mibCastes({} as never, { ...b, type: 9 }, men)).toEqual([0x2a, 0x2a, 0x19]); // Barrack1 (vtable+0xb0): школа/казарма
    expect(mibCastes({} as never, { ...b, type: 1 }, men)).toEqual([0x2a, 0x2a, 0x2a]); // Store1: +0xba не задан — «*»
  });
  it('наместник: живой, своего племени, не умирает и не призрак', () => {
    const g = (o: object) => [{ caste: 7, tribe: 0, cur: [10], doing: 0, ...o }];
    expect(hasGovernor({} as never, 0, g({}))).toBe(true);
    expect(hasGovernor({} as never, 0, g({ tribe: 1 }))).toBe(false);
    expect(hasGovernor({} as never, 0, g({ cur: [0] }))).toBe(false);
    expect(hasGovernor({} as never, 0, g({ doing: 10 }))).toBe(false);
    expect(hasGovernor({} as never, 0, g({ doing: 2 }))).toBe(false);
  });
  it('мест — параметр selap <ТИП>_ROOM_FOR_PEOPLE', () => {
    expect(buildingRoom(defaultParams(), BOSSBLD)).toBe(defaultParams().PALACE_ROOM_FOR_PEOPLE);
    expect(buildingRoom(undefined, BOSSBLD)).toBeNull();
  });
  it('счётчики (FUN_080c2ea0): хижина — 4; Store1 — ни одного; дворец — раб и места; снос — ни одного', () => {
    const ctx = (b: Building): PanelCtx => ({ state: { save: { game: { realm: { provinces: { items: [{ men: [], buildings: [b] }] } } } } } as never,
      province: 0, tribe: 0, res: {} as never, values: STUB_VALUES, params: defaultParams(), ui: panelUiIdle() });
    const bld = (type: number, o: Partial<Building> = {}) => ({ type, index: 1, tribe: 0, workers: [], assignedMen: new Array(42).fill(0), underConstruction: 0, unkB9: 0, ...o } as unknown as Building);
    // этап 24 (кусок В2): к каждому счётчику добавлена область подсказки kind 'help' — рисуемые счётчики считаем без неё
    const n = (b: Building) => counterElements(ctx(b), b).filter(e => e.kind !== 'help').length;
    expect(n(bld(17))).toBe(4); // Hut: mester, slave, szallito, max
    expect(n(bld(1))).toBe(0); // Store1: ресурса нет, vslot24 = 0 и cc = 5 → ни мастера, ни раба; тип 1 — без мест
    expect(n(bld(BOSSBLD))).toBe(2); // дворец: раб и места ✅ кадр bld
    expect(n(bld(17, { unkB9: 1 }))).toBe(0); // снос (+0xb9): все скрыты
  });
  it('подсказки счётчиков (этап 24, кусок В2): у каждого видимого счётчика — область +0x50 cVOBuildingInfo 0x80c2650', () => {
    const keys = ['bldstat_worker', 'bldstat_slave', 'bldstat_transporter', 'bldstat_max']; // таблица В2, stages/24-ui-tails/out/scenarios.md
    const res = { sdb: () => ({ entries: keys.map(key => ({ key })) }), str: (k: string) => k } as never;
    const ctx = (b: Building): PanelCtx => ({ state: { save: { game: { realm: { provinces: { items: [{ men: [], buildings: [b] }] } } } } } as never,
      province: 0, tribe: 0, res, values: STUB_VALUES, params: defaultParams(), ui: panelUiIdle() });
    const bld = (type: number, o: Partial<Building> = {}) => ({ type, index: 1, tribe: 0, workers: [], assignedMen: new Array(42).fill(0), underConstruction: 0, unkB9: 0, ...o } as unknown as Building);
    const helps = (b: Building) => {
      const c = ctx(b), els = counterElements(c, b);
      const h = els.filter(e => e.kind === 'help');
      expect(h.length).toBe(els.length - h.length); // по одной на счётчик
      return h.map(e => (e.kind === 'help' ? e.text(c) : null));
    };
    expect(helps(bld(17))).toEqual(keys); // Hut: все четыре
    expect(helps(bld(BOSSBLD))).toEqual(['bldstat_slave', 'bldstat_max']);
    expect(helps(bld(1))).toEqual([]);
    expect(helps(bld(17, { unkB9: 1 }))).toEqual([]);
  });
});

describe('кнопки дворца → команды (критерий 11)', () => {
  it('Governor, Upgrade, радио «торговец» → buyGovernor, upgradePalace, setEducation; партия не меняется', async () => {
    const app = await AppSession.open(diskFiles());
    const click = (p: { x: number; y: number }) => {
      app.input({ kind: 'move', ...p }); app.tick(0);
      app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
      app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
    };
    click((r => ({ x: r.x + 5, y: r.y + 5 }))(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Enter — Ok заставки
    await app.settled(); app.tick(0);
    const before = saveGame(app.game!.state);
    click({ x: 320, y: 282 }); // храм (targets.json panels-new, ✅ кадр bld)
    const c = app.panelCtx()!;
    const r = (id: string) => { const x = panelRegions(BLD_PANEL, c).find(q => q.id === id)!.rect; return { x: x.x + 5, y: x.y + 5 }; }; // число: внутри кнопки
    expect(r('bld-governor')).toEqual({ x: SIDE_RECT.x + 0x12 + 5, y: SIDE_RECT.y + 0x1ab + 5 });
    click(r('bld-governor')); click(r('bld-upgrade')); click(r('bld-edu-32'));
    app.tick(100_000);
    const got = app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled').map(e => e.command.type);
    expect(got).toEqual(expect.arrayContaining(['buyGovernor', 'upgradePalace', 'setEducation']));
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
});
