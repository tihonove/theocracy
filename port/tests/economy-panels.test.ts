// Этап 15, кусок А: экономика на панелях игры (src/app/economy-panels.ts, src/app/economy-values.ts).
//   1) Числа (критерий 1): каждое место PanelValueMap, которое наполняет экономика, — то же число, что у вида `economy`
//      лаборатории (src/app/economy-lab.ts) на состояниях built/econ-*, или (у мест без ячейки вида) — функция экономики;
//      на заглушке экономики места пусты; сторож — в связке нет своих формул.
//   2) Команды: щелчок по кнопке панели в партии с economy=original → команда доходит до экономики и меняет состояние так
//      же, как прямая команда экономики на копии состояния; команды без исполнителя — unhandled.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUILDING_TYPES, createRunner, homeProvince, loadGame, menOf, resolveModules, saveGame, type Command, type GameEvent, type GameState, type Province,
} from '../src/core/index.ts';
import { C, jewelRecipe, newBuilding, provinceRate, R, recount, workersPanel } from '../src/economy/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { ECONOMY_STATES } from '../states/built/economy.ts';
import { economyTablesHtml } from '../src/app/economy-lab.ts';
import { ECONOMY_VALUES } from '../src/app/economy-values.ts';
import { ECONOMY_PLACES, economyPanelValues, economyReal, mibDismissMan, panelCommand, panelValuesFor, queryOf } from '../src/app/economy-panels.ts';
import { AppSession } from '../src/app/session.ts';
import { BUILD_HOTKEY, INFO_HOTKEY } from '../src/app/panels.ts';
import { panelLabCtx, panelLabFrame } from '../src/app/panel-lab.ts';
import { realmPanelLabFrame } from '../src/app/panels/realm-lab.ts';
import { realmPanelCtx } from '../src/app/panels/realm.ts';
import { slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';
import { workFile } from './lib/data.ts';
import {
  BLD_PANEL, BUILD_PANEL, buildButtonId, INFO_PANEL, panelRegions, panelUiIdle, STUB_VALUES, VALUE_NAMES, type PanelCtx, type PanelValueName,
} from '../src/view/panels/index.ts';
import { confirmPanel } from '../src/view/panels/windows/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { Resources } from '../src/view/index.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

const files = diskFiles();
const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const real = (id: string) => openSession(cat, src, parseAddress(`view=economy&state=built/${id}&modules=economy=original&game=pause`));
const stub = (id: string) => openSession(cat, src, parseAddress(`view=economy&state=built/${id}&game=pause`));
const PROV = 25; // число: Halls of Freedom — провинция состояний econ-*

/** Контекст панели (то, что получает элемент `value` панели): выделенная постройка b. */
const ctxOf = (s: Session, b: number | null, values = panelValuesFor(s.modules, s.params)): PanelCtx =>
  ({ state: s.state, province: PROV, tribe: 0, res: null as unknown as Resources, values, params: s.params, ui: { ...panelUiIdle(), selectedBuilding: b } });
/** Число места, как его берёт панель (view/panels: `c.values[name](c)`); нет источника — null. */
const shown = (c: PanelCtx, name: PanelValueName) => c.values[name]?.(c) ?? null;

/** Ячейка таблицы вида `economy` (economy-lab.ts): строка data-b (здание) или первая строка таблицы, столбец data-k. */
function cellOf(html: string, table: string, row: string | null, k: string): string | undefined {
  const t = new RegExp(`<table id="${table}">(.*?)</table>`).exec(html)?.[1] ?? '';
  const r = row === null ? t : new RegExp(`<tr ${row}>(.*?)</tr>`).exec(t)?.[1];
  if (r === undefined) return undefined;
  return new RegExp(`<td data-k="${k}">(.*?)</td>`).exec(r)?.[1];
}
const text = (v: number | string | null) => (v === null ? '' : String(v));

const ECON = ECONOMY_STATES.map(b => b.id);

describe('числа панелей = числа вида economy лаборатории (критерий 1)', () => {
  it('места экономики — все места §4 этапа 14, которые наполняет этап 7 (кроме health — см. assumptions.md; food — этап 24)', () => {
    const want = VALUE_NAMES.filter(n => !n.startsWith('info.health.'));
    for (const n of want) expect(ECONOMY_PLACES, n).toContain(n);
    for (const n of ['bld.recipe.gold', 'bld.recipe.jade', 'bld.recipe.jewel', ...[0, 1, 2, 3, 4, 5].map(r => `bld.storeMonthly.${r}`)])
      expect(ECONOMY_PLACES, n).toContain(n);
    for (const n of ['info.health.villagers', 'info.health.army']) expect(ECONOMY_PLACES, n).not.toContain(n);
  });

  it.each(ECON)('%s: здания (Monthly, In province stores, готово %, Finish in), школы (Days left), Births per year', async id => {
    const s = await real(id), p = homeProvince(s.state.save), html = economyTablesHtml(s);
    expect(p.buildings.length).toBeGreaterThan(0);
    let compared = 0;
    for (const b of p.buildings) {
      const c = ctxOf(s, b.index), row = `data-b="${b.index}"`;
      expect(text(shown(c, 'bld.monthlyProduction')), `${id} #${b.index} monthly`).toBe(cellOf(html, 'econ-buildings', row, 'monthly'));
      expect(text(shown(c, 'bld.inStores')), `${id} #${b.index} inStores`).toBe(cellOf(html, 'econ-buildings', row, 'inStores'));
      expect(text(shown(c, 'bld.finishIn')), `${id} #${b.index} finishIn`).toBe(cellOf(html, 'econ-buildings', row, 'finishIn'));
      expect(text(shown(c, 'bld.need')), `${id} #${b.index} need`).toBe(cellOf(html, 'econ-buildings', row, 'need'));
      if (b.underConstruction) expect(text(shown(c, 'bld.buildPercent'))).toBe(cellOf(html, 'econ-buildings', row, 'percent'));
      else expect(shown(c, 'bld.buildPercent')).toBe(100); // готовая — 100 % (cBuilding::vslot21)
      const dl = cellOf(html, 'econ-school', row, 'daysLeft');
      if (dl !== undefined) expect(text(shown(c, 'bld.daysLeft')), `${id} #${b.index} daysLeft`).toBe(dl);
      else expect(shown(c, 'bld.daysLeft')).toBeNull();
      compared++;
    }
    expect(compared).toBe(p.buildings.length);
    expect(text(shown(ctxOf(s, null), 'info.birthsPerYear'))).toBe(cellOf(html, 'econ-people', null, 'birthsPerYear'));
  });

  it.each(ECON)('%s: Province Info Monthly, склад по ресурсам, казна — функции экономики', async id => {
    const s = await real(id), p = homeProvince(s.state.save), c = ctxOf(s, null);
    for (let r = 0; r < R.count; r++) expect(shown(c, `info.monthly.${r}` as PanelValueName)).toBe(provinceRate(p, r, s.params));
    const store = p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('Store1')) ?? p.buildings[0];
    const sc = ctxOf(s, store.index);
    for (let r = 0; r < R.jewel; r++) expect(shown(sc, `bld.storeMonthly.${r}` as PanelValueName)).toBe(provinceRate(p, r, s.params));
    expect(shown(c, 'province.jewels')).toBe(recount(s.state.save.game, p, s.params).total[R.jewel]);
  });

  it('у лесопилки с рабами Monthly и Province Info Monthly дерева не нули (числа видны)', async () => {
    const s = await real('econ-hut-slaves'), p = homeProvince(s.state.save);
    const hut = p.buildings.find(b => b.assignedMen[C.Slave] > 0 && b.type === BUILDING_TYPES.indexOf('Hut'))!;
    expect(shown(ctxOf(s, hut.index), 'bld.monthlyProduction')).toBeGreaterThan(0);
    expect(shown(ctxOf(s, null), 'info.monthly.2')).toBeGreaterThan(0);
  });

  it('ювелирная: рецепт — jewelRecipe по запасам провинции; не ювелирная — пусто', async () => {
    const s = await real('econ-hut-slaves'), p = homeProvince(s.state.save);
    const g = newBuilding(s.state, BUILDING_TYPES.indexOf('Goldsmith1'), 0, 1, 1, s.params)!;
    g.underConstruction = 0;
    p.buildings.push(g);
    const L = recount(s.state.save.game, p, s.params), rec = jewelRecipe(L.total[R.jade], L.total[R.gold], s.params);
    const c = ctxOf(s, g.index);
    expect([shown(c, 'bld.recipe.gold'), shown(c, 'bld.recipe.jade'), shown(c, 'bld.recipe.jewel')]).toEqual([rec.gold, rec.jade, rec.jewels]);
    expect(shown(ctxOf(s, p.buildings[0].index), 'bld.recipe.jewel')).toBeNull();
    // нет провинции / постройки — пусто
    expect(ECONOMY_VALUES['info.monthly.0']({ ...queryOf(c, s.params), province: 9999 })).toBeNull();
    expect(ECONOMY_VALUES['bld.recipe.gold']({ ...queryOf(c, s.params), building: 99999 })).toBeNull();
  });

  it('заглушка экономики — места пусты; настоящая — места есть (сессия игры, вид лаборатории)', async () => {
    const s = await stub('econ-hut-slaves');
    expect(economyReal(s.modules)).toBe(false);
    expect(panelValuesFor(s.modules, s.params)).toBe(STUB_VALUES);
    expect(panelValuesFor(null, s.params)).toBe(STUB_VALUES);
    const r = await real('econ-hut-slaves');
    expect(Object.keys(panelValuesFor(r.modules, r.params)).sort()).toEqual([...ECONOMY_PLACES].sort());
    expect(panelValuesFor(r.modules, r.params)).toBe(panelValuesFor(r.modules, r.params)); // один набор на модуль
    expect(Object.keys(economyPanelValues(r.params)).length).toBe(ECONOMY_PLACES.length);
  });

  it('лаборатория: панель здания и Province Info Realm с числами экономики отличаются от заглушки', async () => {
    const s = await real('econ-hut-slaves'), p = homeProvince(s.state.save);
    const hut = p.buildings.find(b => b.assignedMen[C.Slave] > 0 && b.type === BUILDING_TYPES.indexOf('Hut'))!;
    const values = panelValuesFor(s.modules, s.params);
    const app = await AppSession.open(files);
    expect(panelLabCtx(app, s.state, 'panel-bld', { bld: hut.index, values }).values).toBe(values);
    const lit = await panelLabFrame(files, 'panel-bld', s.state, { bld: hut.index, values });
    const dark = await panelLabFrame(files, 'panel-bld', s.state, { bld: hut.index });
    expect(Buffer.from(lit.px.buffer).equals(Buffer.from(dark.px.buffer))).toBe(false);
    const info = await realmPanelLabFrame(files, 'realm-info', s.state, { open: 1, values });
    const infoStub = await realmPanelLabFrame(files, 'realm-info', s.state, { open: 1 });
    expect(Buffer.from(info.px.buffer).equals(Buffer.from(infoStub.px.buffer))).toBe(false);
  });
});

describe('сторож: в связке нет своих формул (всё из port/src/economy/)', () => {
  const app = resolve(dirname(fileURLToPath(import.meta.url)), '../src/app');
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'|`[^`]*`/g, "''");
  const body = (t: string, from: string, to: string) => { const i = t.indexOf(from); return t.slice(i, t.indexOf(to, i)); };

  it('economy-panels.ts: нет арифметики и Math, кроме стрелки «+» касты (assignMen; «−» с этапа 37 — manDismiss); импорт правил — только economy/index.ts', () => {
    const t = readFileSync(resolve(app, 'economy-panels.ts'), 'utf8');
    const code = strip(t);
    expect(code).not.toMatch(/Math\./);
    expect(code).not.toMatch(/[^/*]\s*[*%]\s*[^/*=]/);
    expect(code.replace(/import[^;]*;/g, '')).not.toMatch(/[\w)\]]\s*\/\s*[\w(]/);
    const pm = code.match(/[\w)\]]+\s*[-+]\s*\d/g) ?? [];
    expect(pm).toEqual(['now + 1']);
    const imports = [...t.matchAll(/from '([^']+)'/g)].map(m => m[1]);
    expect(imports.filter(i => i.includes('economy/'))).toEqual(['../economy/index.ts']);
    expect(imports.every(i => ['../core/index.ts', '../economy/index.ts', '../view/panels/index.ts', './economy-values.ts'].includes(i))).toBe(true);
  });

  it('economy-values.ts: источники мест — вызовы функций экономики, без арифметики', () => {
    const t = readFileSync(resolve(app, 'economy-values.ts'), 'utf8');
    const code = strip(body(t, '/** Province_RatePerPeriod', 'export type EconValueName'));
    expect(code).not.toMatch(/Math\./);
    expect(code).not.toMatch(/[\w)\]]\s*[-+*/%]\s*[\w(]/);
    for (const f of ['provinceRate', 'jewelRecipe', 'monthlyOf', 'ledgerOf', 'buildPercent', 'finishInOf', 'schoolDaysLeft', 'birthsPerYear'])
      expect(code, f).toContain(`${f}(`);
  });
});

// ---------------------------------------------------------------- команды кнопок → экономика

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: { x: number; y: number }) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); restSide(app); };
async function play(modules: string = PLAY_MODULES): Promise<AppSession> {
  const app = await AppSession.open(files, modules, REGISTRY);
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
  key(app, 0x48); // число: Enter — Ok заставки
  await app.settled(); app.tick(0);
  return app;
}
const prov = (st: GameState): Province => st.save.game.realm.provinces.items[PROV]!;
const unhandled = (app: AppSession) => app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled');
const commands = (app: AppSession) => app.log.filter((a): a is { type: 'command'; command: Command } => a.type === 'command').map(a => a.command);
const region = (app: AppSession, panel: typeof BLD_PANEL, id: string) => panelRegions(panel, app.panelCtx()!).find(r => r.id === id);
/** Прямая команда экономики на копии состояния (свой прогон с тем же набором модулей): состояние после. */
function direct(before: Uint8Array, app: AppSession, cmds: Command[]): GameState {
  const st = loadGame(before);
  const rng = RNG.get(before); // ГСЧ в .tsg не пишется: открытая провинция с боем (combat=original) тратит его каждый кадр
  if (rng) st.rng = structuredClone(rng);
  // этап 34 (строка 3): купленный наместник в открытой провинции сразу выходит из дворца (userCmd 5) — копия для buyGovernor
  // тоже «в открытой провинции» (экран как у игры); остальные команды — в закрытой, как было
  if (cmds.some(c => c.type === 'buyGovernor') && app.game!.state.screen.kind === 'province') st.screen = structuredClone(app.game!.state.screen);
  const r = createRunner(st, resolveModules(PLAY_MODULES, REGISTRY), app.params);
  for (const c of cmds) r.send(c);
  r.stepBy(0);
  return st;
}
/** Снимок для direct: сохранение + состояние ГСЧ на тот же момент (ГСЧ в .tsg нет; в игре его тратят кадры боя). */
const RNG = new WeakMap<Uint8Array, GameState['rng']>();
const snap = (st: GameState) => { const b = saveGame(st); RNG.set(b, structuredClone(st.rng)); return b; };
/** Что меняют команды экономики (постройки без кэша походов `work` — его ведут кадры открытой провинции; люди — каста,
 *  работа, HP, сытость; поля провинции наместника, обучения, догона): открытая провинция в игре и закрытая копия сравнимы. */
function econ(st: GameState): string {
  const p = prov(st);
  return JSON.stringify({
    b: p.buildings.map(({ work: _w, ...b }) => b),
    m: p.men.flatMap(menOf).map(m => [m.index, m.caste, m.workBuilding ?? null, m.cur[0], m.food]),
    g: [p.governorOn, p.eduQuota, p.jobs, p.lastEmulateDay, p.lastEatDay, p.birthAccumulator],
  });
}
/** Выделить постройку (как щелчок по ней на карте — FUN_080fd5d0; кнопки панели берутся с панели этой постройки). */
function select(app: AppSession, building: number): void {
  const pr = app.shell.prov!;
  app.shell = { ...app.shell, prov: { ...pr, selectedBuilding: building, selectedMen: [], panel: true, slide: undefined, panels: { ...pr.panels!, side: { open: true, child: 'bld' } } } };
}
const FRAME = 83_334; // число: кадр провинции, мкс
const PALACE_AT = { x: 320, y: 282 }; // число: храм (дворец) новой партии — targets.json panels-new этапа 14
const BOSSBLD = BUILDING_TYPES.indexOf('Bossbld');

describe('кнопки панелей → команды экономики (economy=original)', () => {
  it('перевод: assignMen → assignWorkers (±1 к назначенным), setEducation → educate, setGovernor → governor, openProvinceInfo → provinceInfo; заглушка — как есть', async () => {
    const s = await real('econ-hut-slaves'), p = homeProvince(s.state.save);
    const hut = p.buildings.find(b => b.assignedMen[C.Slave] > 0)!;
    const n = workersPanel(p, hut, C.Slave).assigned;
    const m = s.modules, base = { tribe: 0, province: PROV };
    expect(panelCommand({ type: 'assignMen', ...base, building: hut.index, caste: C.Slave, add: true }, s.state, m))
      .toEqual([{ type: 'assignWorkers', ...base, building: hut.index, caste: C.Slave, count: n + 1, stop: true }]); // этап 50, п. 16: «+» — и Man_CmdStop(1) (труба 0x1d)
    // «−» (этап 37, замечание 18): труба 0x1c модулю боя — кого, решает mibDismissMan (cVOBldMIB::Notify 0x80e1f70)
    const out = mibDismissMan(p, hut, C.Slave);
    expect(out).not.toBeNull();
    expect(panelCommand({ type: 'assignMen', ...base, building: hut.index, caste: C.Slave, add: false }, s.state, m))
      .toEqual([{ type: 'manDismiss', ...base, man: out }]);
    expect(panelCommand({ type: 'assignMen', ...base, building: hut.index, caste: C.Builder, add: false }, s.state, m)).toEqual([]); // некого
    const bad: Command = { type: 'assignMen', ...base, building: 99999, caste: C.Slave, add: true };
    expect(panelCommand(bad, s.state, m)).toEqual([bad]);
    expect(panelCommand({ type: 'setEducation', ...base, building: 99999, caste: 31 }, s.state, m))
      .toEqual([{ type: 'educate', ...base, building: 99999, caste: 31, count: 0 }]);
    expect(panelCommand({ type: 'setGovernor', ...base, on: true }, s.state, m)).toEqual([{ type: 'governor', ...base, on: true }]);
    expect(panelCommand({ type: 'openProvinceInfo', ...base }, s.state, m)).toEqual([{ type: 'provinceInfo', ...base }]);
    // этап 78 (замечание 48): закрытие — она же как есть и Governor_Run закрытия (FUN_0807b7e0 стр. 4227–4231)
    expect(panelCommand({ type: 'closeProvinceInfo', ...base }, s.state, m)).toEqual([{ type: 'closeProvinceInfo', ...base }, { type: 'provinceInfoClose', ...base }]);
    const same: Command[] = [{ type: 'build', ...base, building: 17, x: 1, y: 1 }, { type: 'timeLock' }];
    for (const c of same) expect(panelCommand(c, s.state, m)).toEqual([c]);
    const st = await stub('econ-hut-slaves');
    const a: Command = { type: 'assignMen', ...base, building: hut.index, caste: C.Slave, add: true };
    expect(panelCommand(a, st.state, st.modules)).toEqual([a]);
  });

  it('дворец: + раба (cVOBldMIB) → assignWorkers; радио «шпион» → educate; Governor → buyGovernor — как прямые команды', async () => {
    const app = await play();
    click(app, PALACE_AT);
    const palace = prov(app.game!.state).buildings.find(b => b.index === app.shell.prov!.selectedBuilding)!;
    expect(palace.type).toBe(BOSSBLD);
    const steps: [string, (before: GameState) => Command][] = [
      ['mib-202', st => ({ type: 'assignWorkers', tribe: 0, province: PROV, building: palace.index, caste: C.Slave,
        count: workersPanel(prov(st), prov(st).buildings.find(b => b.index === palace.index)!, C.Slave).assigned + 1 })],
      ['bld-edu-31', () => ({ type: 'educate', tribe: 0, province: PROV, building: palace.index, caste: 31, count: palace.school!.educateCount })],
      ['bld-governor', () => ({ type: 'buyGovernor', tribe: 0, province: PROV, building: palace.index })],
    ];
    // этап 50 (п. 12): «+» cVOBldMIB пишет в трубу — ядро получает команду в начале следующего кадра провинции, а кадр открытой
    // провинции меняет и прочее (сравнить состояние с закрытой копией нельзя): у «+» сверяем команду, ушедшую ядру, и её итог
    const r0 = app.game!.runner, send = r0.send.bind(r0), sent: Command[] = [];
    r0.send = (c: Command) => { sent.push(c); send(c); };
    for (const [id, cmd] of steps) {
      const before = snap(app.game!.state), want = direct(before, app, [cmd(loadGame(before))]);
      const r = region(app, BLD_PANEL, id);
      expect(r, id).toBeDefined();
      click(app, center(r!.rect));
      app.tick(0);
      if (id === 'mib-202') {
        const a0 = palace.assignedMen[C.Slave];
        expect(sent.filter(c => c.type === 'assignWorkers'), id).toEqual([]); // до кадра — в трубе
        app.tick(FRAME);
        expect(sent.filter(c => c.type === 'assignWorkers'), id).toEqual([{ ...cmd(loadGame(before)), stop: true }]); // «+» панели — и Man_CmdStop (этап 50, п. 16)
        expect(palace.assignedMen[C.Slave], id).toBe(a0 + 1);
        continue;
      }
      expect(econ(app.game!.state) === econ(want), id).toBe(true);
      expect(econ(app.game!.state) === econ(loadGame(before)), `${id}: состояние изменилось`).toBe(false);
    }
    expect(unhandled(app).map(e => e.command.type)).toEqual([]);
    expect(commands(app).map(c => c.type)).toEqual(['assignMen', 'setEducation', 'buyGovernor']);
    expect(palace.school!.educatedCaste).toBe(31);
  });

  it('дворец: Upgrade → upgradePalace (казна −JEWEL_TO_ECENTER); Province Info: наместник → governor, обучение ± → train', async () => {
    const app = await play();
    click(app, PALACE_AT);
    const p = prov(app.game!.state);
    const palace = p.buildings.find(b => b.index === app.shell.prov!.selectedBuilding)!;
    // казны хватит на обе кнопки (новая партия — 450): правкой поля, как состояния econ-* «для чего команды у игрока нет»
    const jewelsAt = p.buildings.find(b => b.stock[R.jewel] > 0) ?? p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('Store1'))!;
    jewelsAt.stock[R.jewel] += app.params.JEWEL_TO_ECENTER + app.params.EGY_DB_GOVERNOR_ARA;
    for (const id of ['bld-governor', 'bld-upgrade']) {
      const before = snap(app.game!.state);
      const cmd: Command = id === 'bld-governor' ? { type: 'buyGovernor', tribe: 0, province: PROV, building: palace.index } : { type: 'upgradePalace', tribe: 0, province: PROV, building: palace.index };
      const want = direct(before, app, [cmd]);
      click(app, center(region(app, BLD_PANEL, id)!.rect)); app.tick(0);
      expect(econ(app.game!.state) === econ(want), id).toBe(true);
    }
    expect(palace.upgraded).toBeTruthy();
    // Province Info: кнопка наместника (есть наместник) → governor on
    key(app, INFO_HOTKEY);
    const g = region(app, INFO_PANEL, 'info-governor');
    expect(g, 'кнопка наместника').toBeDefined();
    let before = snap(app.game!.state);
    let want = direct(before, app, [{ type: 'governor', tribe: 0, province: PROV, on: true }]);
    click(app, center(g!.rect)); app.tick(0);
    expect(p.governorOn).toBeTruthy();
    expect(econ(app.game!.state) === econ(want)).toBe(true);
    // обучение + (доступно: governorOn, улучшенный дворец, школа касты — казарма новой партии учит касту 26)
    const edu = panelRegions(INFO_PANEL, app.panelCtx()!).find(r => /^info-edu-\d+-plus$/.test(r.id));
    expect(edu, 'обучение ±').toBeDefined();
    before = snap(app.game!.state);
    click(app, center(edu!.rect)); app.tick(0);
    const sent = commands(app).at(-1)!;
    expect(sent.type).toBe('train');
    want = direct(before, app, [sent]);
    expect(econ(app.game!.state) === econ(want)).toBe(true);
    expect(p.eduQuota.some(n => n > 0)).toBe(true);
    expect(unhandled(app).filter(e => e.command.type !== 'closeProvinceInfo').map(e => e.command.type)).toEqual([]);
  });

  it('сетка: постройка + щелчок по карте → build (фундамент); dem → Yes → demolish', async () => {
    const app = await play();
    const p = prov(app.game!.state), n0 = p.buildings.length;
    key(app, BUILD_HOTKEY);
    const type = BUILDING_TYPES.indexOf('Store1');
    const btn = region(app, BUILD_PANEL, buildButtonId(type))!;
    // точка карты, где место подходит (проверка места оригинала — economy/place.ts): перебором по экрану
    let at: { x: number; y: number } | null = null, before = snap(app.game!.state);
    for (let y = 120; y < 560 && !at; y += 40) for (let x = 40; x < 600 && !at; x += 40) { // число: шаг перебора точек экрана (своё)
      if (app.shell.prov!.panels!.placing !== type) click(app, center(btn.rect));
      before = snap(app.game!.state);
      click(app, { x, y }); app.tick(0);
      if (p.buildings.length > n0) at = { x, y };
    }
    expect(at, 'нашлась точка для склада').not.toBeNull();
    const sent = commands(app).filter(c => c.type === 'build').at(-1)!;
    expect(sent).toMatchObject({ type: 'build', tribe: 0, province: PROV, building: type });
    const want = direct(before, app, [sent]);
    expect(econ(app.game!.state)).toBe(econ(want));
    const nb = p.buildings.at(-1)!;
    expect(nb.underConstruction).toBe(1);
    expect(app.game!.state.save.game.realm.provinces.items[PROV]!.buildings.length).toBe(n0 + 1);
    expect(unhandled(app).map(e => e.command.type)).toEqual([]);
    // неподходящие точки перебора — отказ в обработке нажатия (FUN_081e0510 case 5 — проверка места vslot5 до команды; этап 24,
    // кусок Г): команды build нет, в полосе — warning_bldplace_* (до этапа 24 — ответ исполнителя buildRefused в такте)
    expect(commands(app).filter(c => c.type === 'build')).toHaveLength(1);
    expect(app.msgBar.msgs.some(m => m.key.startsWith('warning_bldplace_'))).toBe(true);
    // снос фундамента: панель постройки → dem → окно → Yes
    if (app.shell.prov!.panels!.placing !== null) key(app, BUILD_HOTKEY);
    select(app, nb.index);
    const dem = region(app, BLD_PANEL, 'bld-demolish');
    expect(dem, 'кнопка сноса').toBeDefined();
    click(app, center(dem!.rect));
    const yes = panelRegions(confirmPanel('demolish'), app.panelCtx()!).find(r => r.id === 'confirm-yes')!;
    before = snap(app.game!.state);
    click(app, center(yes.rect)); app.tick(0);
    const d = direct(before, app, [{ type: 'demolish', tribe: 0, province: PROV, building: nb.index }]);
    expect(econ(app.game!.state)).toBe(econ(d));
    expect(nb.unkB9).toBe(1);
    expect(unhandled(app).map(e => e.command.type)).toEqual([]);
  });

  it('Province Info открыт → provinceInfo: догон провинции (Emulate + EatHealBirth за сегодня), числа после открытия — с догоном', async () => {
    const app = await play();
    const st = app.game!.state, p = prov(st), day = st.save.game.realm.day;
    // провинция отстала на сутки (курсор прохода не дошёл — FUN_081faba0 с бюджетом 21 мс): правкой полей
    p.lastEmulateDay = day - 1; p.lastEatDay = day - 1;
    const before = snap(st), want = direct(before, app, [{ type: 'provinceInfo', tribe: 0, province: PROV }]);
    key(app, INFO_HOTKEY);
    expect(app.shell.prov!.panels!.info).toBe(true);
    app.tick(0);
    expect(p.lastEmulateDay).toBe(day);
    expect(p.lastEatDay).toBe(day);
    expect(econ(st) === econ(want)).toBe(true);
    expect(econ(st) === econ(loadGame(before))).toBe(false);
    const c = app.panelCtx()!;
    expect(shown(c, 'info.birthsPerYear')).toBe(ECONOMY_VALUES['info.birthsPerYear'](queryOf(c, app.params)));
    expect(unhandled(app).map(e => e.command.type)).toEqual([]);
    // закрыть — closeProvinceInfo: исполнителя нет (Trash не разобран) — unhandled
    key(app, INFO_HOTKEY); app.tick(0);
    expect(unhandled(app).map(e => e.command.type)).toEqual(['closeProvinceInfo']);
    // чужая провинция — отказ экономики
    app.game!.runner.send({ type: 'provinceInfo', tribe: 3, province: PROV }); app.tick(0); // число: чужое племя
    expect(unhandled(app).at(-1)!.reason).toMatch(/not your/);
  });

  it('Realm: Info → своя провинция (сохранение s3-built) → provinceInfo: догон и числа экономики на Province Info', async () => {
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), workFile('5-core/saves/s3-built/X.tsg')]]);
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
    click(app, { x: 43, y: 291 }); await app.settled(); // число: Load (сценарий menu этапа 0)
    click(app, { x: 400, y: 156 }); await app.settled(); // число: слот 0
    app.tick(0);
    expect(app.shell.screen).toBe('realm');
    const st = app.game!.state, p = prov(st), day = st.save.game.realm.day;
    p.lastEmulateDay = day - 1; p.lastEatDay = day - 1; // отстала на сутки — правкой полей
    const before = snap(st), want = direct(before, app, [{ type: 'provinceInfo', tribe: 0, province: PROV }]);
    click(app, { x: 185, y: 13 }); // число: кнопка Info cRealmMenu (0xaf, 3) — середина
    click(app, { x: 421, y: 352 }); app.game!.runner.stepBy(0); // число: Halls of Freedom на карте Realm (frames_realm.py)
    expect(app.shell.realmPanels?.info).toBe(PROV);
    expect(commands(app)).toContainEqual({ type: 'openProvinceInfo', tribe: 0, province: PROV });
    expect(unhandled(app).map(e => e.command.type)).toEqual([]);
    expect(p.lastEmulateDay).toBe(day);
    expect(econ(st)).toBe(econ(want));
    const c = realmPanelCtx(app.realmPanelCtx()!, PROV, null);
    expect(shown(c, 'info.birthsPerYear')).toBe(ECONOMY_VALUES['info.birthsPerYear'](queryOf(c, app.params)));
    expect(shown(c, 'info.monthly.0')).toBe(provinceRate(p, R.corn, app.params));
  });

  it('без исполнителя в экономике: leaveBuilding и menOrder promote — модуль боя (этапы 37 и 76: не unhandled), экономика партии не меняется (setStoreLimit — Realm, этап 10; trashResource — экономика, этап 16)', async () => {
    const app = await play();
    const before = snap(app.game!.state);
    for (const c of [
      { type: 'leaveBuilding', tribe: 0, province: PROV, building: 477 },
      { type: 'menOrder', tribe: 0, province: PROV, men: [1], order: 'promote', code: 0x23 },
    ] as Command[]) (app as unknown as { act(a: { type: 'command'; command: Command }): void }).act({ type: 'command', command: c });
    app.tick(0);
    expect(unhandled(app).map(e => e.command.type)).toEqual([]); // этап 50 (п. 12): обе — трубой, ждут кадра провинции
    expect(econ(app.game!.state) === econ(loadGame(before))).toBe(true);
    app.tick(FRAME);
    expect(unhandled(app).map(e => e.command.type)).toEqual([]); // этап 76 (замечание 46): promote исполняет модуль боя (человека №1 нет — ничего)
    expect(econ(app.game!.state) === econ(loadGame(before))).toBe(true); // и кадр с ними экономику не тронул
    expect(econ(app.game!.state) === econ(loadGame(before))).toBe(true);
  });

  it('заглушка экономики: щелчок → команда панели как есть (unhandled), числа пусты', async () => {
    const app = await play('economy=stub');
    click(app, PALACE_AT);
    click(app, center(region(app, BLD_PANEL, 'mib-202')!.rect)); app.tick(FRAME); // этап 50 (п. 12): труба — до кадра провинции
    expect(unhandled(app).map(e => e.command.type)).toEqual(['assignMen']);
    expect(app.values()).toBe(STUB_VALUES);
    expect(app.panelCtx()!.values).toBe(STUB_VALUES);
    // свои источники приложения — поверх экономики
    const real2 = await play();
    real2.panelValues = { 'bld.inStores': () => 7 }; // число: значение примера
    expect(real2.values()['bld.inStores']!(real2.panelCtx()!)).toBe(7);
    expect(real2.values()['bld.monthlyProduction']).toBeDefined();
  });
});
