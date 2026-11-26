// Этап 31, кусок Г2 (критерий 9): выбор касты для ставящейся постройки — cVOBuildingSelection 0x80fb1e0 (раскладка по
// FUN_080fbb70, Paint vslot1 0x80fb6d0, кнопки cVOManPic), когда показывается (cVOBuildings::Notify 0xed → FUN_080fd6c0:
// mouseState 0), что делает кнопка (FUN_080fc760: SetEducatedType постройки «в руке», FUN_080fd5d0 — сетка, mouseState 5).
// Порт: каста идёт поставленной постройке командой setEducation (экономика: educate) по событию buildingPlaced.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { BUILDING_TYPES, PROVINCE_FRAME_US, type Command } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelLabFrame } from '../src/app/panels/lab.ts';
import { loadGame } from '../src/core/index.ts';
import {
  BLDSEL_PANEL, BLDSEL_TYPES, BUILD_HOTKEY, bldselButtonId, bldselLayout, buildButtonId, panelRegions, sidePanelOf,
} from '../src/view/panels/index.ts';
import { gameFile } from './lib/data.ts';
import { panelCtx } from './lib/panel-frames.ts';
import { click, key, newGame } from './lib/port-saves.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const SPACE = 0x51, RIGHT = 2; // число: eKeyCode пробела; правая кнопка
const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const commands = (app: AppSession): Command[] => app.log.flatMap(a => ('type' in a && a.type === 'command' ? [(a as { command: Command }).command] : []));

describe('cVOBuildingSelection: раскладка (FUN_080fbb70, cVOBuildingSelection ctor 0x80fb1e0)', () => {
  it('0xed шлётся для Barrack1, Barracka2, Barrackb1, Barrackb2, School1, School2, Schoolb1, Schoolb2 (cVOBuildings::Notify)', () => {
    expect([...BLDSEL_TYPES].map(t => BUILDING_TYPES[t]).sort()).toEqual(['Barrack1', 'Barracka2', 'Barrackb1', 'Barrackb2', 'School1', 'School2', 'Schoolb1', 'Schoolb2']);
  });
  it('School1 — лесоруб, шахтёр, крестьянин (v1.raw); казармы — лучник, мечник, копейщик (v1.raw); School2 — пять (v2.raw); прочие — как конструктор, касту не ставят', () => {
    expect(bldselLayout(T('School1'))).toMatchObject({ castes: [0x13, 0x14, 0xf], set: true, img: 'data/panel/bldstat/choose/v1.raw' });
    for (const n of ['Barrack1', 'Barracka2']) expect(bldselLayout(T(n))).toMatchObject({ castes: [6, 0x1a, 1], set: true, help: ['HTLE_GT_Bld_SelectManPic6', 'HTLE_GT_Bld_SelectManPic7', 'HTLE_GT_Bld_SelectManPic8'] });
    expect(bldselLayout(T('School2'))).toMatchObject({ castes: [0x13, 0x14, 0xf, 0xe, 8], set: true, img: 'data/panel/bldstat/choose/v2.raw' });
    for (const n of ['Schoolb1', 'Schoolb2', 'Barrackb1', 'Barrackb2']) expect(bldselLayout(T(n))).toMatchObject({ castes: [0x13, 0x14, 0xf], set: false, img: null });
  });
  it('кнопки: места A…E (0xb | 0x3e | 0x6f, 0x93 | 0xd4), сообщения 0xee…0xf2; лучник без кузницы — без кнопки, подсказка _6_Not', async () => {
    const st = loadGame(gameFile('data/campaign/init.dat'));
    const c = await panelCtx(st, { placing: T('School2') });
    const rs = panelRegions(BLDSEL_PANEL, c).filter(r => r.id.startsWith('bldsel-'));
    expect(rs.map(r => [r.id, r.rect.x - 0x280, r.rect.y - 0x1e])).toEqual([[bldselButtonId(0x13), 0xb, 0x93], [bldselButtonId(0x14), 0x3e, 0x93], [bldselButtonId(0xf), 0x6f, 0x93], [bldselButtonId(0xe), 0xb, 0xd4], [bldselButtonId(8), 0x6f, 0xd4]]);
    const b = await panelCtx(st, { placing: T('Barrack1') });
    expect(panelRegions(BLDSEL_PANEL, b).filter(r => r.id.startsWith('bldsel-')).map(r => r.id)).toEqual([bldselButtonId(0x1a), bldselButtonId(1)]);
    const p = st.save.game.realm.provinces.items[25]!;
    p.buildings.push({ ...p.buildings[0]!, type: T('Blacksmith'), underConstruction: 0, unkB9: 0, tribe: 0 }); // готовая кузница (FUN_081ecad0(·, 5, 1))
    const b2 = await panelCtx(st, { placing: T('Barrack1') });
    expect(panelRegions(BLDSEL_PANEL, b2).filter(r => r.id.startsWith('bldsel-')).map(r => r.id)).toEqual([bldselButtonId(6), bldselButtonId(0x1a), bldselButtonId(1)]);
  });
});

describe('ввод: сетка → выбор касты → постановка → команда setEducation', () => {
  it('School1: выбор — mouseState 0 (щелчок по карте не ставит, призрака нет); шахтёр — сетка, в руке; постановка — build, затем educate 0x14', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, SPACE);
    key(app, BUILD_HOTKEY);
    const regions = () => panelRegions(sidePanelOf(app.shell.prov!.panels!.side, app.panels)!, app.panelCtx()!);
    const s1 = T('School1');
    click(app, mid(regions().find(r => r.id === buildButtonId(s1))!.rect));
    expect(app.shell.prov!.panels).toMatchObject({ placing: s1, choosing: true, side: { child: 'bldsel' } });
    // точка карты, где School1 годна (ищем по сетке, у порта — та же проверка vslot5)
    let good: { x: number; y: number } | null = null;
    for (const [x, y] of [[300, 400], [350, 480], [100, 300]] as const) {
      app.input({ kind: 'move', x, y }); app.tick(0);
      expect(app.provinceScreen()!.ghost).toBeNull(); // выбор касты — призрака нет ✅ кадры bldsel
    }
    const n0 = commands(app).length;
    click(app, { x: 300, y: 400 });
    expect(commands(app).slice(n0).filter(c => c.type === 'build')).toEqual([]); // mouseState 0 — щелчок не ставит
    click(app, { x: 300, y: 400 }, RIGHT); // правая — не снимает (mouseState 0: приказ выделенным)
    expect(app.shell.prov!.panels!.placing).toBe(s1);
    click(app, mid(regions().find(r => r.id === bldselButtonId(0x14))!.rect));
    expect(app.shell.prov!.panels).toMatchObject({ placing: s1, choosing: false, placingCaste: 0x14, side: { child: 'build' } });
    for (let y = 300; y < 560 && !good; y += 20) for (let x = 40; x < 600 && !good; x += 20) {
      app.input({ kind: 'move', x, y }); app.tick(0);
      if (app.provinceScreen()!.ghost?.ok) good = { x, y };
    }
    expect(good).not.toBeNull();
    click(app, good!);
    const b = commands(app).filter(c => c.type === 'build').at(-1);
    expect(b).toMatchObject({ type: 'build', building: s1 });
    app.tick(PROVINCE_FRAME_US); app.tick(PROVINCE_FRAME_US);
    const p = app.game!.state.save.game.realm.provinces.items[25]!;
    const placed = p.buildings.filter(x => x.type === s1).at(-1)!;
    expect(app.shell.prov!.panels).toMatchObject({ placing: null, choosing: false, placingCaste: null });
    app.tick(PROVINCE_FRAME_US);
    expect(placed.school?.educatedCaste).toBe(0x14);
  }, 120_000);
  it('b при панели выбора — панель людей, в руке пусто (0xb8: FUN_080fd4f0)', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, SPACE);
    key(app, BUILD_HOTKEY);
    const regions = () => panelRegions(sidePanelOf(app.shell.prov!.panels!.side, app.panels)!, app.panelCtx()!);
    click(app, mid(regions().find(r => r.id === buildButtonId(T('School2')))!.rect));
    expect(app.shell.prov!.panels!.side.child).toBe('bldsel');
    key(app, BUILD_HOTKEY);
    expect(app.shell.prov!.panels).toMatchObject({ placing: null, choosing: false, side: { child: 'men' } });
  }, 120_000);
});

describe('каталог: built/bldsel-blacksmith(-building) — кузница готова / строится (FUN_081ecad0(·, 5, 1))', () => {
  it('готовая — у казармы три кнопки (лучник есть); строится — две (лучник бледный, _6_Not)', async () => {
    const { BLDSEL_STATES } = await import('../states/built/bldsel.ts');
    const ids = (id: string) => async () => {
      const st = BLDSEL_STATES.find(x => x.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')));
      return panelRegions(BLDSEL_PANEL, await panelCtx(st, { placing: T('Barrack1') })).filter(r => r.id.startsWith('bldsel-')).map(r => r.id);
    };
    expect(await ids('bldsel-blacksmith')()).toEqual([bldselButtonId(6), bldselButtonId(0x1a), bldselButtonId(1)]);
    expect(await ids('bldsel-blacksmith-building')()).toEqual([bldselButtonId(0x1a), bldselButtonId(1)]);
  }, 60_000);
});

describe('лаборатория: вид panel-bldsel (place=тип)', () => {
  it('открывается на init, кадр не пустой; разные типы — разные кадры', async () => {
    const st = loadGame(gameFile('data/campaign/init.dat'));
    const a = await panelLabFrame(diskFiles(), 'panel-bldsel', st, { placing: T('School1') });
    const b = await panelLabFrame(diskFiles(), 'panel-bldsel', st, { placing: T('School2') });
    expect(a.px.some(v => v !== 0)).toBe(true);
    expect(Buffer.from(a.px.buffer).equals(Buffer.from(b.px.buffer))).toBe(false);
  }, 60_000);
});
