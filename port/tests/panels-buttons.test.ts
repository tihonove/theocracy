// Критерий 11 этапа 14, кусок Г: кнопки, у которых не было теста «клик → команда в такте» (assignMen, setGovernor, train), и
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
import { BLD_CLASS_STATES } from '../states/built/bld-classes.ts';
import { PROVINCE } from './lib/panel-frames.ts';

declare module '../src/view/panels/values.ts' {
  interface PanelValueMap { 'test.upkeep': true }
}

const PALACE_AT = { x: 320, y: 282 }; // число: храм (дворец) новой партии — targets.json panels-new, ✅ кадр bld
const click = (app: AppSession, p: { x: number; y: number }) => {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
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
    const mib = panelRegions(BLD_PANEL, app.panelCtx()!).find(r => /^mib-\d+$/.test(r.id) && Number(r.id.slice(4)) % 2 === 1); // число: нечётное — «добавить»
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
    app.panels = { ...app.panels, bld: extendPanel(app.panels.bld, c => [
      { kind: 'value', name: 'test.upkeep', x: 0x3a, y: 0x1a4, font: 'data/fonts/small_black.mft' }, // число: пример panels.md
      { kind: 'button', id: 'bld-example', x: BTN.x, y: BTN.y, img: 'data/panel/bldstat/4all/emp.raw', pressedImg: 'data/panel/bldstat/4all/empb.raw',
        msg: 0xd9, command: x => ({ type: 'setJob', tribe: x.tribe, province: x.province, job: 0, value: 0 }) }, // число: пример panels.md
    ].filter(() => c.ui.selectedBuilding !== null)) };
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
