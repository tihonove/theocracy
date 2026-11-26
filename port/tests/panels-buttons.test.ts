// Критерий 11 этапа 14, кусок Г: кнопки, у которых не было теста «клик → команда в такте» (assignMen, setGovernor, train;
// menGroup, leaveSquad, cast, caravanCargo, caravanDump, caravanTrade проверялись только panelAction/panelFired), и
// пример out/panels.md «как этапам 7–10 добавить на панель число / кнопку и команду» — выполнен как написан: место числа
// объявлено слиянием PanelValueMap, источник дан приложению (app.panelValues), кнопка добавлена extendPanel поверх панели
// постройки (app.panels.bld); щелчок по ней — команда ядра в журнале такта, партия без исполнителя не меняется.
import { describe, expect, it } from 'vitest';
import { saveGame, type GameEvent } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { INFO_HOTKEY } from '../src/app/panels.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BLD_PANEL, extendPanel, INFO_PANEL, panelRegions, SIDE_RECT } from '../src/view/panels/index.ts';
import { createFrame, type TextButton } from '../src/view/index.ts';
import { paintPanel } from '../src/view/panels/index.ts';
import { MEN_EXTRA_STATES } from '../states/built/men-extra.ts';
import { REALM_PANEL_STATES } from '../states/built/realm-panels.ts';
import { menOf } from '../src/core/index.ts';
import { realmPanelRegions, realmPanelsIdle } from '../src/app/panels/realm.ts';
import { tradeUiOf } from '../src/view/panels/index.ts';
import { BLD_CLASS_STATES } from '../states/built/bld-classes.ts';
import { PROVINCE } from './lib/panel-frames.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

declare module '../src/view/panels/values.ts' {
  interface PanelValueMap { 'test.upkeep': true }
}

const PALACE_AT = { x: 320, y: 282 }; // число: храм (дворец) новой партии — targets.json panels-new, ✅ кадр bld
const click = (app: AppSession, p: { x: number; y: number }) => {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
};
const inside = (r: { x: number; y: number }) => ({ x: r.x + 5, y: r.y + 5 }); // число: внутри кнопки
const unhandled = (app: AppSession) => app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled').map(e => e.command);

async function newGame(): Promise<AppSession> {
  const app = await AppSession.open(diskFiles());
  click(app, inside(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Enter — Ok заставки
  await app.settled(); app.tick(0);
  return app;
}

describe('кнопки без теста клика → команды-заготовки в такте (критерий 11)', () => {
  it('Province Info с наместником: кнопка наместника → setGovernor, обучение + → train; дворец: + касты в cVOBldMIB → assignMen; партия не меняется', async () => {
    const app = await newGame();
    // дворец до правок состояния (улучшенный дворец — другая картинка, точка щелчка — по кадру неулучшенного)
    const before0 = saveGame(app.game!.state);
    click(app, PALACE_AT);
    expect(app.shell.prov!.panels!.side.child).toBe('bld');
    const mib = panelRegions(BLD_PANEL, app.panelCtx()!).find(r => /^mib-\d+$/.test(r.id) && Number(r.id.slice(4)) % 2 === 0); // число: чётное — «добавить» (cVOBldMIB::Notify 0x80e1f70)
    expect(mib, 'кнопка + касты в cVOBldMIB дворца').toBeDefined();
    click(app, inside(mib!.rect));
    app.tick(100_000);
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before0))).toBe(true);
    // состояния каталога этапа: наместник включён (окно работ, обучение доступно) + школы (обучаемые касты)
    for (const b of [MEN_EXTRA_STATES.find(x => x.id === 'panels-info-governor')!, BLD_CLASS_STATES.find(x => x.id === 'panels-bld-schools')!])
      b.build(app.game!.state);
    // обучение ± доступно только при улучшенном дворце (Education Centre, FUN_0807b7e0 стр. 3820–3925: Bossbld vtable+0x70)
    app.game!.state.save.game.realm.provinces.items[PROVINCE]!.buildings.find(b => b.type === 0x26)!.upgraded = 1; // число: 0x26 — Bossbld
    const before = saveGame(app.game!.state);
    app.input({ kind: 'key', code: INFO_HOTKEY, qualifier: 0 }); app.tick(0);
    expect(app.shell.prov!.panels!.info).toBe(true);
    const regs = panelRegions(INFO_PANEL, app.panelCtx()!);
    const gov = regs.find(r => r.id === 'info-governor');
    const edu = regs.find(r => /^info-edu-\d+-plus$/.test(r.id));
    expect(gov, 'кнопка наместника видна (Province_HasGovernor)').toBeDefined();
    expect(edu, 'обучение доступно (governorOn и школа касты)').toBeDefined();
    click(app, inside(gov!.rect));
    click(app, inside(edu!.rect));
    app.input({ kind: 'key', code: INFO_HOTKEY, qualifier: 0 }); app.tick(0); // закрыть Info
    expect(app.shell.prov!.panels!.info).toBe(false);
    app.tick(100_000);
    const got = unhandled(app);
    expect(got.find(c => c.type === 'setGovernor')).toEqual({ type: 'setGovernor', tribe: 0, province: PROVINCE, on: false });
    expect(got.find(c => c.type === 'train')).toMatchObject({ type: 'train', tribe: 0, province: PROVINCE });
    expect(got.find(c => c.type === 'assignMen')).toMatchObject({ type: 'assignMen', tribe: 0, province: PROVINCE, add: true });
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
});

describe('out/panels.md «как добавить»: место числа + кнопка через extendPanel → команда в такте', () => {
  it('источник места даёт число — оно рисуется; щелчок по новой кнопке — setJob в журнале такта; партия не меняется', async () => {
    const app = await newGame();
    const BTN = { x: 0x57, y: 0x1f5 }; // число: пример panels.md — место кнопки emp (FUN_080e3ab0)
    app.panelValues = { ...app.panelValues, 'test.upkeep': () => 12345 }; // число: значение примера
    app.panels = { ...app.panels, bld: extendPanel(app.panels.bld, () => [
      { kind: 'value', name: 'test.upkeep', x: 0x3a, y: 0x1a4, font: 'data/fonts/small_black.mft' }, // число: пример panels.md
      { kind: 'button', id: 'bld-example', x: BTN.x, y: BTN.y, img: 'data/panel/bldstat/4all/emp.raw', pressedImg: 'data/panel/bldstat/4all/empb.raw',
        msg: 0xd9, command: x => ({ type: 'setJob', tribe: x.tribe, province: x.province, job: 0, value: 0 }) }, // число: пример panels.md
    ]) };
    const before = saveGame(app.game!.state);
    click(app, PALACE_AT);
    const c = app.panelCtx()!;
    // число рисуется: с источником и без — разные пиксели в поле места
    const lit = (v: typeof app.panelValues) => { const f = createFrame(); paintPanel(f, app.panels.bld, { ...c, values: v }); return f.px.slice(); };
    expect(lit(app.panelValues)).not.toEqual(lit({}));
    const r = panelRegions(app.panels.bld, c).find(q => q.id === 'bld-example')!;
    expect(r.rect).toMatchObject({ x: SIDE_RECT.x + BTN.x, y: SIDE_RECT.y + BTN.y });
    click(app, inside(r.rect));
    app.tick(100_000);
    expect(unhandled(app).filter(x => x.type === 'setJob')).toEqual([{ type: 'setJob', tribe: 0, province: PROVINCE, job: 0, value: 0 }]);
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
});

describe('кнопки панелей людей и торговли: щелчок → команда в такте (критерий 11)', () => {
  const sideBtn = (app: AppSession, id: string) => {
    const r = panelRegions(app.panels.men, app.panelCtx()!).find(q => q.id === id);
    expect(r, id).toBeDefined();
    return inside(r!.rect);
  };
  const select = (app: AppSession, men: number[]) => {
    app.shell.prov!.selectedMen = men; // выделение — состояние оболочки (рамка/щелчок по карте — не предмет теста)
    app.shell.prov!.panels = { ...app.shell.prov!.panels!, side: { open: true, child: 'men' } };
    app.shell.prov!.panel = true; // этап 24: панель видна и стоит (иначе оболочка начнёт её выезд — app/side-slide.ts)
    app.tick(0);
  };
  it('группа: GROUP → menGroup; один в отряде: UNGROUP → leaveSquad; жрец: кнопка заклинания → cast; партия не меняется', async () => {
    const app = await newGame();
    const own0 = app.game!.state.save.game.realm.provinces.items[PROVINCE]!.men[0]!;
    // GROUP: три лучника и Spearman_Hero (один лидер — SelectedMen_CanFormSquad), как tests/panels-group.test.ts
    const grp = [...menOf(own0).filter(m => m.caste === 6).slice(0, 3), menOf(own0).find(m => m.caste === 34)!].map(m => m.index); // число: 6 — лучник, 34 — Spearman_Hero
    const before0 = saveGame(app.game!.state);
    select(app, grp);
    click(app, sideBtn(app, 'men-group'));
    app.tick(100_000);
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before0))).toBe(true);
    for (const id of ['panels-man-squads', 'panels-man-priests']) MEN_EXTRA_STATES.find(x => x.id === id)!.build(app.game!.state);
    const before = saveGame(app.game!.state);
    const own = app.game!.state.save.game.realm.provinces.items[PROVINCE]!.men[0]!;
    // UNGROUP одного: лучник отряда героя (built/panels-man-squads)
    const member = own.groups.find(g => g.leader.index === 768)!.members[0]!; // число: Spearman_Hero init.dat
    select(app, [member.index]);
    click(app, sideBtn(app, 'man-ungroup'));
    // жрец (built/panels-man-priests): кнопка заклинания 1
    const priest = menOf(own).find(m => m.caste === 21)!; // число: 21 — жрец сферы 1 (Moon)
    select(app, [priest.index]);
    click(app, sideBtn(app, 'spell-1'));
    app.tick(100_000);
    const got = unhandled(app);
    expect(got.find(c => c.type === 'menGroup')).toEqual({ type: 'menGroup', tribe: 0, province: PROVINCE, men: grp, group: true });
    expect(got.find(c => c.type === 'leaveSquad')).toEqual({ type: 'leaveSquad', tribe: 0, province: PROVINCE, men: [member.index] });
    expect(got.find(c => c.type === 'cast')).toEqual({ type: 'cast', tribe: 0, province: PROVINCE, spell: 1 });
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
  it('Transportation Panel (built/realm-caravan): Tharm1 ▲ и «выбросить» → caravanCargo, caravanDump; Tharm2 Exit → caravanTrade', async () => {
    const app = await newGame();
    const st = app.game!.state;
    REALM_PANEL_STATES.find(x => x.id === 'realm-caravan')!.build(st);
    const i = st.save.game.realm.realmUnits.items.length - 1, u = st.save.game.realm.realmUnits.items[i]!;
    // поле 9 — грузоподъёмность ≠ 0 (Tharm1/2), поле 13 — назначение + 1 ≠ 0 (Tharm2 при провинции окна) — FUN_08196c70, имена полей ❓
    u.fields[9] = 10; u.fields[13] = 26; // число: свои значения
    u.id = st.save.game.realm.provinces.items[25].town + 1; // число: отряд в городе 25 (+0x10 ≠ 0) — стрелки ящиков Tharm1 доступны (этап 16)
    app.input({ kind: 'key', code: 1, qualifier: 0 }); app.tick(0); // Escape (eKeyCode 1) — в Realm (чужих нет)
    expect(app.shell.screen).toBe('realm');
    const before = saveGame(st);
    const open = (province: number) => {
      app.shell.realmPanels = { ...(app.shell.realmPanels ?? realmPanelsIdle()), trade: tradeUiOf(st, i, app.params ?? { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }, province) };
      app.tick(0);
    };
    const btn = (id: string) => {
      const r = (realmPanelRegions(app.shell.realmPanels!, app.realmPanelCtx()!) ?? []).find(q => q.id === id);
      expect(r, id).toBeDefined();
      return inside(r!.rect);
    };
    // Tharm1 (окно со своей точки — двойной щелчок по отряду, tests/realm-panels.test.ts): ▲ груза и «выбросить» ресурса 0
    open(-1);
    expect(app.shell.realmPanels!.trade!.mode).toBe(1);
    click(app, btn('trade-up-0'));
    click(app, btn('trade-dump-0'));
    // Tharm2 — окно с провинцией назначения: в игре его открывает Caravan Command Panel (этап 16: tests/realm-trade-flow.test.ts) — здесь ставим состояние окна
    open(25); // число: провинция назначения
    expect(app.shell.realmPanels!.trade!.mode).toBe(2);
    click(app, btn('trade-exit'));
    app.tick(100_000);
    const got = unhandled(app).map(c => c.type);
    expect(got).toEqual(expect.arrayContaining(['caravanCargo', 'caravanDump', 'caravanTrade']));
    expect(Buffer.from(saveGame(st)).equals(Buffer.from(before))).toBe(true);
  });
});
