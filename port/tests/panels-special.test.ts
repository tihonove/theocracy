// Особые постройки и пирамиды (этап 16, кусок А; критерии 1, 3): раскладка по коду вида (адреса — в тестах), кнопки →
// команды в такте. Кадры — tests/panels-special-frames.test.ts.
//   cVOBldMen — FUN_080f5020 (конструктор), FUN_080f6200 (записи), FUN_080f5ef0 (места), vslot1 0x80f57f0, Notify 0x80f64d0,
//     cVOBldPanel::Notify 0x80fab50 (0xd9 / 0xea / 0xdb / 0xda);
//   cVOBldPyramid — конструктор 0x80efe60 (cVOAdjustableNumber FUN_080ffa80 в (0x62, 0x18c)), Notify 0x80f1270 (0 / 1 →
//     Inc/DecEducationCount FUN_081b92d0 / FUN_081b93c0), vslot6 0x80f0660 (подсказки HTLE_GT_Bld_CeremonyB*);
//   cVOBldScroll 0x80f4f80 / cVOBldMonsta 0x80f4fd0 — vslot1/vslot2 пустые, vslot6 = cVOBldSuper::vslot6;
//   cVOBldSacrifice FUN_080f6890 — в дерево cVOBldPanel не вставляется.
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, saveGame, type Command, type GameEvent, type GameState } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import {
  BLD_MEN_ORDER, BLD_PANEL, bldMenElements, bldMenEntries, bldMenNextPage, ceremonyHelpText, firstInside, otherElements, panelRegions,
  subPanelsOf, TENT, type ButtonElement, type Element, type PanelCtx,
} from '../src/view/panels/index.ts';
import { ceremonyHelpKey } from '../src/app/magic-values.ts';
import { stepEducationCount } from '../src/economy/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { panelCtx } from './lib/panel-frames.ts';
import { selap } from './lib/economy.ts';

const X = join(workDir(), '16-panels-rest/a/saves/a-pyr/X.tsg');
const TENT_SAVE = join(workDir(), '10-realm/scenarios/m4-w-22-enter/after-enter.tsg');
const MOON = 714, SCROLL = 818, MONSTA = 879, TENT_IDX = 629; // число: Building.index (frames_special.py; Tent — этап 10, провинция 22)
const load = (f: string): GameState => { const b = readFileSync(f); return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const btn = (els: Element[], id: string): ButtonElement | undefined => els.find((e): e is ButtonElement => e.kind === 'button' && e.id === id);
const has = (f: string) => existsSync(f);

describe('cVOBldMen: раскладка по коду (FUN_080f5020, vslot1 0x80f57f0)', () => {
  it('порядок каст +0x70 — перестановка 42 каст', () => {
    expect(BLD_MEN_ORDER).toHaveLength(42);
    expect([...BLD_MEN_ORDER].sort((a, b) => a - b)).toEqual([...Array(42).keys()]);
  });
  it.runIf(has(X))('пирамида a-pyr: записи по порядку каст, места 3×3 с кнопкой epm и числом; tkhg, emv; без next', async () => {
    const s = load(X), c = await panelCtx(s, { selectedBuilding: MOON, bldMenPage: 0 });
    const b = s.save.game.realm.provinces.items[25]!.buildings.find(x => x.index === MOON)!;
    const e = bldMenEntries(c, b);
    expect(e).toEqual([{ caste: 0x15, count: 1 }, { caste: 0x19, count: 6 }]); // жрец Луны (0x15) раньше раба (0x19) — порядок +0x70
    const els = bldMenElements(c, b, 0);
    expect(btn(els, 'bld-tkhg')).toMatchObject({ x: 7, y: 0x1f5, msg: 0xdb, ui: 'bld-men-close' });
    expect(btn(els, 'bld-men-back')).toMatchObject({ x: 0x57, y: 0x1f5, msg: 0xea, ui: 'bld-men-close' });
    expect(btn(els, 'bld-men-out-0')).toMatchObject({ x: 0xf + 0x19, y: 0x9b + 0x5a, msg: 0xc6 });
    expect(btn(els, 'bld-men-out-1')).toMatchObject({ x: 0xf + 0x19 + 0x2c, y: 0x9b + 0x5a, msg: 0xc7 });
    expect(btn(els, 'bld-men-out-2')).toBeUndefined();
    expect(btn(els, 'bld-men-next')).toBeUndefined();
    // «выгнать»: первый внутри с кастой места (Notify 0xc6 + место) → manLeave с флагом 1 (труба 0x1b → FUN_080a8b60(man, 1))
    expect(btn(els, 'bld-men-out-1')!.command!(c)).toEqual({ type: 'manLeave', tribe: 0, province: 25, men: [firstInside(c, b, 0x19)!], flag: true });
    expect(firstInside(c, b, 0x19)).toBe(b.workers.find(i => menOf(s.save.game.realm.provinces.items[25]!.men[0]!).find(m => m.index === i)?.caste === 0x19));
    expect(help(els, 'bld-men-back', c)).toBe('Back to the building info');
  });
  it('страницы: next есть, если запись страница + 9 или страница ≠ 0; 0xda — +9, нет записи — 0 (cVOBldPanel::Notify)', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({ caste: BLD_MEN_ORDER[i]!, count: 1 }));
    expect(bldMenNextPage(ten, 0)).toBe(9);
    expect(bldMenNextPage(ten, 9)).toBe(0);
    expect(bldMenNextPage(ten.slice(0, 9), 0)).toBe(0);
  });
  it.runIf(has(X))('пирамида: 10 каст внутри — next (0x2f, 0x1f5; 0xda), на странице 9 — одно место', async () => {
    const s = load(X), p = s.save.game.realm.provinces.items[25]!, b = p.buildings.find(x => x.index === MOON)!;
    const men = menOf(p.men[0]!).slice(0, 10);
    BLD_MEN_ORDER.slice(0, 10).forEach((cs, i) => { men[i]!.caste = cs; });
    b.workers = men.map(m => m.index);
    const c = await panelCtx(s, { selectedBuilding: MOON, bldMenPage: 0 });
    expect(btn(bldMenElements(c, b, 0), 'bld-men-next')).toMatchObject({ x: 0x2f, y: 0x1f5, msg: 0xda, ui: 'bld-men-next' });
    const p9 = bldMenElements(c, b, 9);
    expect(p9.filter(e => e.kind === 'button' && e.id.startsWith('bld-men-out-')).map(e => (e as ButtonElement).id)).toEqual(['bld-men-out-0']);
    expect(btn(p9, 'bld-men-next')).toBeDefined(); // страница ≠ 0
  });
  it.runIf(has(TENT_SAVE))('палатка (тип 0x34): cVOBldMen сама (FUN_080f9120), без emv (FUN_080f6200); 5 мечников', async () => {
    const s = load(TENT_SAVE), b = s.save.game.realm.provinces.items[22]!.buildings.find(x => x.index === TENT_IDX)!;
    expect(b.type).toBe(TENT);
    expect(subPanelsOf(b)).toEqual(['men']);
    const c = { ...(await panelCtx(s, { selectedBuilding: TENT_IDX })), province: 22 };
    const els = BLD_PANEL.elements(c);
    expect(btn(els, 'bld-men-back')).toBeUndefined();
    expect(btn(els, 'bld-tkhg')).toBeDefined();
    expect(bldMenEntries(c, b)).toEqual([{ caste: 0x1a, count: 5 }]);
  });
});

const help = (els: Element[], id: string, c: PanelCtx) => btn(els, id)?.help?.(c)?.trim() ?? null;

describe('пирамида: число рабов cVOAdjustableNumber и подсказка Ceremony', () => {
  it.runIf(has(X))('кнопки kk31 (0x82, 0x18f; 0) и kk32 (0x82, 0x198; 1) → educationCount ±1; число — место bld.pyramid.slaves', async () => {
    const s = load(X), c = await panelCtx(s, { selectedBuilding: MOON });
    const els = BLD_PANEL.elements(c);
    expect(btn(els, 'bld-slaves-up')).toMatchObject({ x: 0x62 + 0x20, y: 0x18c + 3, msg: 0, img: 'data/panel/bldstat/newc/4all/kk31.raw' });
    expect(btn(els, 'bld-slaves-down')).toMatchObject({ x: 0x62 + 0x20, y: 0x18c + 0xc, msg: 1, img: 'data/panel/bldstat/newc/4all/kk32.raw' });
    expect(btn(els, 'bld-slaves-up')!.command!(c)).toEqual({ type: 'educationCount', tribe: 0, province: 25, building: MOON, delta: 1 });
    expect(btn(els, 'bld-slaves-down')!.command!(c)).toEqual({ type: 'educationCount', tribe: 0, province: 25, building: MOON, delta: -1 });
    expect(els.some(e => e.kind === 'image' && e.img === 'data/panel/bldstat/newc/heavy/mker1.raw' && e.x === 0x62 && e.y === 0x18c)).toBe(true);
  });
  it('Inc/DecEducationCount (FUN_081b92d0 / FUN_081b93c0): +1 до числа назначенных рабов, −1 до 0; «без конца» — нет', () => {
    const b = { type: 41, school: { learnTimer: 0, educatedCaste: 0x15, educateCount: 0 }, assignedMen: Array(42).fill(0) } as unknown as Parameters<typeof stepEducationCount>[0]; // число: 41 — Pyramd2
    b.assignedMen[25] = 2; // число: два назначенных раба
    expect(stepEducationCount(b, 1)).toBe(true); expect(stepEducationCount(b, 1)).toBe(true);
    expect(stepEducationCount(b, 1)).toBe(false); // предупреждение warning_noslaveedu
    expect(b.school!.educateCount).toBe(2);
    stepEducationCount(b, -1); stepEducationCount(b, -1); stepEducationCount(b, -1);
    expect(b.school!.educateCount).toBe(0);
    const school = { ...b, type: 24, school: { ...b.school!, educateCount: 0 } }; // число: 24 — School3 (учит без конца)
    expect(stepEducationCount(school, 1)).toBe(false);
    expect(school.school.educateCount).toBe(0);
  });
  it.runIf(has(X))('подсказка Ceremony (vslot6 0x80f0660): NoPriest / NoXP / NoJewel / цена', async () => {
    const P = selap();
    const s = load(X), p = s.save.game.realm.provinces.items[25]!, b = p.buildings.find(x => x.index === MOON)!;
    expect(ceremonyHelpKey(s, p, b, P)).toBe('HTLE_GT_Bld_CeremonyB_NoXP'); // жрец Луны внутри, опыт 0
    const priest = menOf(p.men[0]!).find(m => m.caste === 0x15 && b.workers.includes(m.index))!;
    priest.xp = P.HIGHPRIEST_MINXP;
    s.save.game.tribes[0]!.jewel = 0;
    expect(ceremonyHelpKey(s, p, b, P)).toBe('HTLE_GT_Bld_CeremonyB_NoJewel');
    s.save.game.tribes[0]!.jewel = P.EGY_DB_FOPAP_ARA;
    expect(ceremonyHelpKey(s, p, b, P)).toBe('HTLE_GT_Bld_CeremonyB');
    const c = await panelCtx(s, { selectedBuilding: MOON });
    c.values = { 'bld.pyramid.ceremonyHelp': () => 'HTLE_GT_Bld_CeremonyB' };
    expect(ceremonyHelpText(c)).toBe(`Appointing High Priest: Costs ${P.EGY_DB_FOPAP_ARA} jewels`);
    b.workers = b.workers.filter(i => i !== priest.index);
    expect(ceremonyHelpKey(s, p, b, P)).toBe('HTLE_GT_Bld_CeremonyB_NoPriest');
    s.save.game.tribes[0]!.hasHighPriest[1] = 1; // число: сфера Луны — верховный уже есть: кнопки нет
    expect(ceremonyHelpKey(s, p, b, P)).toBeNull();
  });
});

describe('Scroll, Monsta, Sacrifice', () => {
  it.runIf(has(X))('Scroll и Monsta: подпанель класса + super; своих элементов нет (vslot1/vslot2 пустые, vslot6 cVOBldSuper)', async () => {
    const s = load(X), c = await panelCtx(s, { selectedBuilding: SCROLL });
    for (const [i, k] of [[SCROLL, 'scroll'], [MONSTA, 'monsta']] as const) {
      const b = s.save.game.realm.provinces.items[25]!.buildings.find(x => x.index === i)!;
      expect(subPanelsOf(b)).toEqual(['super', k]);
      expect(otherElements(k, c, b)).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------- щелчок → команда в такте (AppSession)

const click = (app: AppSession, p: { x: number; y: number }) => {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
};
const inside = (r: { x: number; y: number }) => ({ x: r.x + 5, y: r.y + 5 }); // число: внутри кнопки
const unhandled = (app: AppSession): Command[] => app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => 'type' in e && e.type === 'unhandled').map(e => e.command);

async function pyramidSession(modules?: string): Promise<AppSession> {
  const app = modules ? await AppSession.open(diskFiles(), modules, REGISTRY) : await AppSession.open(diskFiles());
  click(app, inside(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Enter — Ok заставки
  await app.settled(); app.tick(0);
  app.startGame(readFileSync(X)); // та же провинция 25 — сохранение a-pyr (пирамида №714 с людьми)
  const pv = app.shell.prov!;
  app.shell = { ...app.shell, prov: { ...pv, panel: true, selectedBuilding: MOON, panels: { ...pv.panels!, side: { open: true, child: 'bld' } } } };
  return app;
}
const region = (app: AppSession, id: string) => panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === id)!;

describe('кнопки → команды в такте', () => {
  it.runIf(has(X))('стрелки числа рабов → educationCount; emp → cVOBldMen; «выгнать» → manLeave; emv — назад (заглушки: unhandled, партия та же)', async () => {
    const app = await pyramidSession();
    const before = saveGame(app.game!.state);
    click(app, inside(region(app, 'bld-slaves-up').rect));
    click(app, inside(region(app, 'bld-slaves-down').rect));
    click(app, inside(region(app, 'bld-men').rect));
    expect(app.shell.prov!.panels!.bldMenPage).toBe(0);
    expect(app.panelCtx()!.ui.bldMenPage).toBe(0);
    click(app, inside(region(app, 'bld-men-out-1').rect));
    click(app, inside(region(app, 'bld-men-back').rect));
    expect(app.shell.prov!.panels!.bldMenPage).toBeNull();
    app.tick(100_000);
    const got = unhandled(app);
    expect(got.filter(c => c.type === 'educationCount')).toEqual([
      { type: 'educationCount', tribe: 0, province: 25, building: MOON, delta: 1 }, { type: 'educationCount', tribe: 0, province: 25, building: MOON, delta: -1 }]);
    expect(got.find(c => c.type === 'manLeave')).toMatchObject({ type: 'manLeave', tribe: 0, province: 25, flag: true });
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
  it.runIf(has(X))('с экономикой и боем оригинала: две стрелки вверх — Educate 2 (кадр pyr-edu2); «выгнать» — раб вышел', async () => {
    const app = await pyramidSession(PLAY_MODULES);
    app.game!.runner.send({ type: 'enterProvince', province: 25 }); app.tick(0); // вход в провинцию — как у «Load → провинция»
    const b = () => app.game!.state.save.game.realm.provinces.items[25]!.buildings.find(x => x.index === MOON)!;
    click(app, inside(region(app, 'bld-slaves-up').rect));
    click(app, inside(region(app, 'bld-slaves-up').rect));
    app.tick(100_000);
    expect(b().school!.educateCount).toBe(2);
    click(app, inside(region(app, 'bld-men').rect));
    const out = (app.panelCtx() && firstInside(app.panelCtx()!, b(), 0x19))!;
    // этап 37: при входе жрец луны (без места работы) выселен из пирамиды (FUN_081ca040) ✅ кадр pyr-in эталона: жрецов 0,
    // рабов 6 — в панели людей одна запись (рабы), место 0
    click(app, inside(region(app, 'bld-men-out-0').rect));
    // вышел (building = 0) — в какой-то такт и снят с работы (выход с флагом: prov vslot 0xfc, этап 37) — как у эталона
    // (after.tsg этапа 16: назначено рабов 6 → 5); до этапа 37 порт вёл его обратно на работу
    const man = () => menOf(app.game!.state.save.game.realm.provinces.items[25]!.men[0]!).find(m => m.index === out)!;
    let left = false;
    for (let i = 0; i < 40 && !left; i++) { app.tick(50_000); left = man().building === 0; } // число: до 2 с по 50 мс
    expect(unhandled(app).some(c => c.type === 'manLeave')).toBe(false);
    expect(left).toBe(true);
    expect(man().workBuilding).toBe(0);
    expect(b().assignedMen[0x19]).toBe(5); // число: назначено рабов 6 → 5 (after.tsg этапа 16)
    for (let i = 0; i < 40; i++) app.tick(50_000); // число: ещё 2 с — назад не идёт
    expect(man().building).toBe(0);
  });
});

describe('лаборатория: состояния special-* и menpage', () => {
  it('menpage → панель людей; палатка из каталога — cVOBldMen без emv; 12 каст — next', async () => {
    const { panelLabOpts } = await import('../src/app/panels/lab.ts');
    expect(panelLabOpts(new URLSearchParams('bld=481&menpage=9'), {})).toMatchObject({ bld: 481, menPage: 9 });
    expect(panelLabOpts(new URLSearchParams('bld=481'), {}).menPage).toBeUndefined();
    const { SPECIAL_STATES } = await import('../states/built/special.ts');
    
    const { gameFile } = await import('./lib/data.ts');
    const st = (id: string) => SPECIAL_STATES.find(b => b.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')), { params: selap() } as never);
    const tent = st('special-tent-castes');
    const c = await panelCtx(tent, { selectedBuilding: 481 });
    const els = BLD_PANEL.elements(c);
    const tb = tent.save.game.realm.provinces.items[25]!.buildings.at(-1)!;
    expect(tb.index).toBe(481); // число: после наибольшего в провинции 25 (init.dat)
    expect(bldMenEntries(c, tb).map(e => e.caste), JSON.stringify(tb.workers)).toHaveLength(12);
    expect(btn(els, 'bld-men-back')).toBeUndefined();
    expect(btn(els, 'bld-men-next')).toBeDefined();
    const pyr = st('special-pyramid-castes'), cp = await panelCtx(pyr, { selectedBuilding: 481, bldMenPage: 9 });
    expect(BLD_PANEL.elements(cp).filter(e => e.kind === 'button' && e.id.startsWith('bld-men-out-'))).toHaveLength(3);
  });
});
