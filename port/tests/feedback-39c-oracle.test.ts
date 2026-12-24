// Этап 39, реализатор В (stages/39-province-enter/out/feedback-c.md, scenarios-c.md): сценарии против записей эталона
// work/39-province-enter/c/* (src/exit_oracle.py, трасса людей по кадрам — ProvTracer реализатора А). Число кадров провинции —
// по трассе (у эталона под out/run ≈ 30 кадров/с ❓ — секунды не переводим). Сверка «по человеку»: клетка и подклетка, в
// постройке — постройка (как tests/feedback-39a.test.ts). Нет записи — сверка с ней пропускается.
//   С-esc   (п. 16): рамка march, правая кнопка (450, 470) и Escape одной пачкой — приказ не исполнен (✅ трасса: последний кадр —
//           все 110 в mode 6), люди стоят; повторный вход — приказ не всплывает (трасса 2: ни одного mode 0).
//   С-move  (п. 12, mode 0 — контроль): рамка march, «идти» к (202, 204), 19 кадров, Escape — 41 перенесены в клетку цели.
//   С-hut   (п. 12, вместимость), С-mitem (mode 3), С-slave (раб, картинка), С-walk (шедшие работники) — ниже.
import { bldDiffs, showBld } from './lib/bld-fields.ts';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { BUILDING_TYPES, menOf, readSave, type Man, type Province, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { restSide } from './lib/side-rest.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL, BLDSEL_PANEL, BUILD_PANEL } from '../src/view/panels/province/index.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const KEY_ESC = 1, KEY_ENTER = 0x48; // число: eKeyCode Escape, Return
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const HOME_ON_REALM = { x: 421, y: 352 }; // число: 25 на карте Realm
const MARCH: [Pt, Pt] = [{ x: 25, y: 185 }, { x: 310, y: 375 }]; // число: рамка march.txt эталона
const FAR = { x: 450, y: 470 }; // число: правый щелчок c/esc
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
function drag(app: AppSession, a: Pt, b: Pt) {
  app.input({ kind: 'move', ...a }); app.tick(0);
  app.input({ kind: 'down', ...a, button: 0 }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
  app.input({ kind: 'up', ...b, button: 0 }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const at = (m: Man) => (m.building ? `b${m.building}` : `${m.x},${m.y},${m.unkF8 & 0xf}`); // число: подклетка — младшие 4 бита +0xf8
const c39 = (f: string) => join(workDir(), '39-province-enter/c', f);
const read = (f: string): SaveData | null => (existsSync(f) ? readSave(new Uint8Array(readFileSync(f))) : null);
const trace = (f: string): { f: number; men: Record<string, { mode: number; status: number; tribe: number; destX: number; destY: number }> }[] | null =>
  (existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : null);
/** Люди провинции 25 (или только `only`), у которых место не как в записи: «номер:порт≠эталон». */
function diff(p: Province, o: SaveData, only?: readonly number[]): string[] {
  const om = new Map(allMen(o.game.realm.provinces.items[HOME]).map(m => [m.index, m]));
  return allMen(p).filter(m => !only || only.includes(m.index))
    .filter(m => !om.has(m.index) || at(m) !== at(om.get(m.index)!)).map(m => `${m.index}:${at(m)}≠${om.has(m.index) ? at(om.get(m.index)!) : '-'}`);
}
async function newGame(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER); // Ok заставки — вход в 25
  await app.settled(); app.tick(0);
  return app;
}
async function leave(app: AppSession) { key(app, KEY_ESC); await app.settled(); app.tick(0); expect(app.shell.screen).toBe('realm'); }
async function reenter(app: AppSession) { click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0); expect(app.shell.province).toBe(HOME); }
const log = (s: string) => process.stderr.write(`\n${s}\n`);

describe('п. 16: приказ в том же такте, что Escape (✅ c/esc)', () => {
  it('рамка march, правая кнопка и Escape без кадра между ними: приказ не исполнен — 110 из 110 стоят, как у эталона', async () => {
    const app = await newGame();
    drag(app, MARCH[0], MARCH[1]); frames(app, 1); // этап 50 (п. 12): выделение — трубой; у эталона рамка — задолго до пачки
    const sel = [...app.shell.prov!.selectedMen];
    expect(sel.length).toBe(41); // число: рамка march — 41
    const before = new Map(allMen(prov(app)).map(m => [m.index, at(m)]));
    app.input({ kind: 'move', ...FAR }); app.tick(0);
    app.input({ kind: 'down', ...FAR, button: 2 }); // нажатие правой — приказ (FUN_081e0510, событие 2) …
    app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 }); // … и Escape в том же кадре (FUN_081e72f0: +0x40aad := 1)
    app.tick(0); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    const moved = allMen(prov(app)).filter(m => before.get(m.index) !== at(m)).map(m => m.index).sort((a, b) => a - b);
    expect(moved).toEqual([55, 1458]); // число: никто, кроме копейщиков у края (ReplaceToSmallMap, п. 11 реализатора А)
    const tr = trace(c39('esc/trace.jsonl'));
    if (tr) { // ✅ последний кадр до выхода: все 110 племени 0 — mode 6 status 13 (приказ не дошёл до cProvince::Do)
      const last = tr[tr.length - 1];
      expect(Object.values(last.men).filter(m => m.tribe === 0 && m.mode !== 6).length).toBe(0); // число: mode 6 — Rest
    }
    const o = read(c39('esc/exit.tsg'));
    if (o) { expect(showBld(bldDiffs(app.game!.state.save, o))).toBe(''); /* все поля построек — этап 95 */ const d = diff(prov(app), o); log(`С-esc выход: расхождений ${d.length} из 110 ${d.slice(0, 5).join(' ')}`); expect(d).toEqual([]); }
    // повторный вход: приказ не всплывает (✅ трасса 2 — ни одного mode 0); 101 кадр, Escape — after.tsg
    await reenter(app);
    const tr2 = trace(c39('esc/trace2.jsonl'));
    frames(app, tr2 ? tr2[tr2.length - 1].f - tr2[0].f + 1 : 100); // число: без трассы — ≈ 100 кадров
    expect(allMen(prov(app)).filter(m => m.combat?.rt.mode === 0).length).toBe(0); // число: mode 0 — «идти»
    if (tr2) expect(tr2.some(f => Object.values(f.men).some(m => m.tribe === 0 && m.mode === 0))).toBe(false);
    await leave(app);
    const o2 = read(c39('esc/after.tsg'));
    if (o2) { expect(showBld(bldDiffs(app.game!.state.save, o2))).toBe(''); /* все поля построек — этап 95 */ const d = diff(prov(app), o2); log(`С-esc после входа: расхождений ${d.length} из 110 ${d.slice(0, 5).join(' ')}`); expect(d.length).toBe(0); }
  }, 300_000);
});

describe('п. 12, контроль mode 0: «идти» и Escape (✅ c/hut-miss — щелчок мимо следа хижины)', () => {
  it('рамка march, «идти» к (202, 204) (цели — из трассы), 19 кадров, Escape: 41 из 41 — как у эталона (цели за рамкой малой карты — ReplaceToSmallMap)', async () => {
    const app = await newGame();
    drag(app, MARCH[0], MARCH[1]);
    const sel = [...app.shell.prov!.selectedMen];
    const tr = trace(c39('hut-miss/trace.jsonl'));
    const first = tr?.find(f => Object.values(f.men).some(m => m.tribe === 0 && m.mode === 0));
    const n = tr && first ? tr[tr.length - 1].f - first.f + 1 : 19; // число: кадров от исполнения приказа до выхода (✅ 792…810)
    if (!first) return; // цели людей — из трассы эталона (групповой приказ FUN_081c0fb0 — этап 36, здесь не сверяется)
    for (const i of sel) { const d = first.men[i]; app.game!.runner.send({ type: 'manMove', tribe: 0, province: HOME, men: [i], x: d.destX, y: d.destY }); }
    frames(app, n);
    await leave(app);
    const o = read(c39('hut-miss/exit.tsg'));
    if (o) { expect(showBld(bldDiffs(app.game!.state.save, o))).toBe(''); /* все поля построек — этап 95 */ const d = diff(prov(app), o, sel); log(`С-move: расхождений ${d.length} из ${sel.length} ${d.slice(0, 5).join(' ')}`); expect(d).toEqual([]); }
  }, 300_000);
});

describe('п. 16: «труба» оболочки — приказ правой кнопкой ждёт кадра провинции (session.ts)', () => {
  /** Новая партия, School1 в (39, 78) и 8 рабов на неё (как b39-carrier), 6 кадров — рабы идут; рамка вокруг первого на экране. */
  async function walkingSlave() {
    const app = await newGame();
    app.game!.runner.send({ type: 'build', tribe: 0, province: HOME, building: BUILDING_TYPES.indexOf('School1'), x: 39, y: 78 }); // число: клетка e37-school
    app.tick(0);
    const site = prov(app).buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!;
    app.game!.runner.send({ type: 'assignWorkers', tribe: 0, province: HOME, building: site.index, caste: 25, count: 8 }); // число: раб, «+» ×8
    frames(app, 40); // число: кадров — вышли и идут к стройке
    const v = app.shell.prov!.view;
    const scr = (m: Man) => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x, y: 10 * m.y - v.y + 30 }); // число: клетка людей → экран ближнего вида
    const m = allMen(prov(app)).find(x => x.workBuilding === site.index && x.building === 0 && scr(x).x > 60 && scr(x).x < 560 && scr(x).y > 90 && scr(x).y < 520)!; // число: окно карты с запасом
    if (!m) log(JSON.stringify(allMen(prov(app)).filter(x => x.workBuilding === site.index).map(x => [x.index, x.building, scr(x)])));
    expect(m).toBeDefined();
    const p = scr(m);
    drag(app, { x: p.x - 14, y: p.y - 30 }, { x: p.x + 14, y: p.y + 8 }); // число: рамка вокруг фигурки
    expect(app.shell.prov!.selectedMen).toEqual([m.index]);
    return { app, m, site };
  }
  const order = (app: AppSession) => { app.input({ kind: 'move', ...FAR }); app.tick(0); app.input({ kind: 'down', ...FAR, button: 2 }); app.tick(0); app.input({ kind: 'up', ...FAR, button: 2 }); app.tick(0); };
  it('правый щелчок и Escape без кадра между ними: раб остался на работе (приказ не исполнен — FUN_081c0fb0 не звался)', async () => {
    const { app, m, site } = await walkingSlave();
    order(app);
    expect(m.workBuilding).toBe(site.index); // до кадра — в «трубе»; до этапа 39 (В) — сразу снят (unassignWork)
    await leave(app);
    expect(m.workBuilding).toBe(site.index);
  }, 300_000);
  it('правый щелчок, затем Escape в такте с кадром провинции: приказ всё равно выброшен (Escape — до cProvince::Do)', async () => {
    const { app, m, site } = await walkingSlave();
    order(app);
    app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 }); app.tick(FRAME); // такт с кадром: «труба» уже пуста
    await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    expect(m.workBuilding).toBe(site.index);
  }, 300_000);
  it('правый щелчок, кадр, Escape: приказ исполнен в кадре — снят с работы (b39-carrier, этап 39 Б) и перенесён в клетку цели', async () => {
    const { app, m, site } = await walkingSlave();
    order(app);
    frames(app, 1);
    expect(m.workBuilding).toBe(0);
    await leave(app);
    expect([m.workBuilding, m.voidPosReason]).toEqual([0, 3]); // число: «стоит» — перенесён ChangeToEmuMode
    expect(site.assignedMen[25]).toBe(7); // число: 8 − 1
  }, 300_000);
});

describe('п. 12а: раб при выходе — картинка груза 0 (cMan_Slave::vslot61) ✅ a/school, c/slave', () => {
  // ввод — как у эталона a/school (stages/37-feedback-7/src/oracle/school.txt; tests/feedback-39a-school.test.ts реализатора А)
  const BUILD_BTN = { x: 371, y: 13 }, PLACE = { x: 240, y: 470 }, SITE = { x: 291, y: 422 }; // число: экран 800 × 600
  const MIB_ADD = 'mib-202'; // число: «+» раба (третий слот cVOBldMIB)
  const region = (app: AppSession, panel: typeof BLD_PANEL, id: string) => { restSide(app); return panelRegions(panel, app.panelCtx()!).find(r => r.id === id); };
  async function school(n: number): Promise<{ app: AppSession; shapesBefore: number[] }> {
    const app = await newGame();
    click(app, BUILD_BTN);
    click(app, center(region(app, BUILD_PANEL, 'build-19')!.rect)); // Small School
    click(app, center(region(app, BLDSEL_PANEL, 'bldsel-19')!.rect));
    app.input({ kind: 'move', ...PLACE }); app.tick(0);
    click(app, PLACE); app.game!.runner.stepBy(0);
    click(app, SITE);
    for (let k = 0; k < n; k++) { const r = region(app, BLD_PANEL, MIB_ADD)!; click(app, center(r.rect)); app.tick(FRAME); } // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра; два «+» без кадра — один (✅ pipe12 A)
    return { app, shapesBefore: [] };
  }
  it.each([
    ['a/school', 'school/exit.tsg', 20, 909 + 200], // число: «+» ×20; кадров — как tests/feedback-39a-school.test.ts (трасса + щелчки)
  ] as const)('%s: перед Escape у носильщиков груз в руках; после выхода у всех рабов 25 картинка 0, как в exit.tsg', async (_id, rec, n, walk) => {
    const { app } = await school(n);
    frames(app, walk);
    const loaded = allMen(prov(app)).filter(m => m.caste === 25 && m.unkB1 !== 0).length; // число: каста раба
    expect(loaded).toBeGreaterThan(0); // носильщики несут камень/дерево (картинка ≠ 0)
    expect(allMen(prov(app)).filter(m => m.caste === 25 && m.work?.cmd).length).toBeGreaterThan(0); // число: каста раба; команды носильщиков есть
    await leave(app);
    // ✅ трасса a/school, кадр выхода 1501: у всех 20 рабов стройки цель 0, res1 = res2 = 7, стадия 0 (в 1498 — 10 со стадией 1)
    expect(allMen(prov(app)).filter(m => m.caste === 25 && m.work?.cmd).map(m => m.index)).toEqual([]); // число: каста раба
    const shapes = allMen(prov(app)).filter(m => m.caste === 25).map(m => m.unkB1); // число: каста раба
    log(`С-slave: перед выходом с грузом ${loaded}; после — ненулевых картинок ${shapes.filter(x => x).length} из ${shapes.length}`);
    expect(shapes.filter(x => x !== 0)).toEqual([]); // до правки — у носильщиков картинка оставалась
    const o = read(join(workDir(), '39-province-enter/a', rec));
    if (o) expect(allMen(o.game.realm.provinces.items[HOME]).filter(m => m.caste === 25 && m.unkB1 !== 0).length).toBe(0); // число: ✅ все 63 — 0
  }, 900_000);
});

// ------------------------------------------------------------------ записи с Load (эталон: свой процесс на каждую запись)
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1
async function loadAndEnter(bytes: Uint8Array): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  await reenter(app);
  return app;
}
/** Кадров провинции у эталона от первого кадра трассы после входа до последнего (выход). */
const traceFrames = (tr: { f: number }[]) => tr[tr.length - 1].f - tr[0].f + 1;

describe('п. 12г: шедшие работники в момент выхода (❓ этапа 26) ✅ c/walk', () => {
  it('s3-built: Load → вход → 0,3 с → Escape — люди 25 по клетке и постройке, как у эталона: 112 из 112', async () => {
    const tr = trace(c39('walk/trace.jsonl')), o = read(c39('walk/exit.tsg'));
    if (!tr || !o) return;
    const app = await loadAndEnter(new Uint8Array(readFileSync(join(workDir(), '5-core/saves/s3-built/X.tsg'))));
    frames(app, traceFrames(tr) - 1); // число: первый кадр трассы — кадр входа (расстановка), дальше — кадры провинции
    await leave(app);
    expect(showBld(bldDiffs(app.game!.state.save, o))).toBe(''); /* все поля построек — этап 95 */
    const d = diff(prov(app), o);
    log(`С-walk: расхождений ${d.length} из ${allMen(prov(app)).length} ${d.slice(0, 6).join(' ')}`);
    // 112 из 112 (этап 50, п. 13: ворота cMan::Process, путь через кадр, поворот 45°/кадр, касание — простой). До правки — 111:
    // 976 (носильщик, стадия 1 — к лесопилке 629) у порта дошёл на кадре 12 и при выходе был в 468; у эталона касается 629 на
    // кадре 16–17 (Building_DispatchCarriersFor: новая цель 468, mode 6 — простой) и при выходе стоит в (73, 224), подклетка 10
    expect(d).toEqual([]);
  }, 600_000);
});

describe('п. 12б: «подобрать» и Escape ✅ c/mitem', () => {
  it('Load mitem-setup → вход → рамка вокруг копейщика → правый щелчок по предмету → 0,3 с → Escape: копейщик у предмета и с ним', async () => {
    const tr = trace(c39('mitem/trace.jsonl')), o = read(c39('mitem/after.tsg'));
    const meta = existsSync(c39('mitem/meta.json')) ? JSON.parse(readFileSync(c39('mitem/meta.json'), 'utf8')) as { spear: number; item: number; scrSpear: [number, number]; scrItem: [number, number] } : null;
    if (!tr || !o || !meta) return;
    const app = await loadAndEnter(new Uint8Array(readFileSync(c39('mitem-setup/start.tsg'))));
    const first = tr.findIndex(f => f.men[meta.spear]?.mode === 3); // число: mode 3 — «подобрать»
    expect(first).toBeGreaterThan(0);
    frames(app, tr[first].f - tr[0].f); // до кадра исполнения приказа — как у эталона
    app.game!.runner.send({ type: 'manPickUp', tribe: 0, province: HOME, men: [meta.spear], item: meta.item });
    frames(app, tr[tr.length - 1].f - tr[first].f + 1);
    await leave(app);
    expect(showBld(bldDiffs(app.game!.state.save, o))).toBe(''); /* все поля построек — этап 95 */
    const sp = allMen(prov(app)).find(m => m.index === meta.spear)!, osp = allMen(o.game.realm.provinces.items[HOME]).find(m => m.index === meta.spear)!;
    log(`С-mitem: порт ${at(sp)} предметы ${sp.items.map(x => x.type)}; эталон ${at(osp)} предметы ${osp.items.map(x => x.type)}`);
    expect(at(sp)).toBe(at(osp));
    expect(sp.items.map(x => [x.type, x.flag])).toEqual(osp.items.map(x => [x.type, x.flag]));
    const oItem = allMen(o.game.realm.provinces.items[HOME]).find(m => m.index === meta.item);
    expect(!oItem || oItem.doing === 10).toBe(allMen(prov(app)).find(m => m.index === meta.item)?.doing === 10); // число: призрак
  }, 600_000);
});

describe('п. 12в: вход в постройку при выходе — места (cBuilding::vslot7) ✅ c/hut', () => {
  it('рамка march (41) → в хижину 462 (8 мест) → Escape до того, как дошли: внутри те же 8, что у эталона', async () => {
    const tr = trace(c39('hut/trace.jsonl')), o = read(c39('hut/exit.tsg'));
    if (!tr || !o) return;
    const app = await newGame();
    drag(app, MARCH[0], MARCH[1]);
    const sel = [...app.shell.prov!.selectedMen];
    const first = tr.find(f => Object.values(f.men).some(m => m.tribe === 0 && m.mode === 1))!; // число: mode 1 — в постройку
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: sel, building: 462 }); // число: хижина 462
    frames(app, tr[tr.length - 1].f - first.f + 1);
    await leave(app);
    expect(showBld(bldDiffs(app.game!.state.save, o))).toBe(''); /* все поля построек — этап 95 */
    const inside = (p: Province) => allMen(p).filter(m => m.building === 462).map(m => m.index).sort((a, b) => a - b); // число: хижина 462
    const mine = inside(prov(app)), theirs = inside(o.game.realm.provinces.items[HOME]);
    const d = diff(prov(app), o, sel);
    log(`С-hut: в хижине порт [${mine}] эталон [${theirs}]; остальные посланные по клетке: расхождений ${d.length} из ${sel.length} ${d.slice(0, 4).join(' ')}`);
    expect(theirs.length).toBe(8); // число: ✅ HUT_ROOM_FOR_PEOPLE
    expect(mine).toEqual(theirs); // до правки — все 41
    // остальные 33 стоят там, куда дошли за 18 кадров: клетки расходятся на 1–2 у 29 при любом числе кадров ±3 — ход группы к
    // постройке (путь, этап 8), не выход; при выходе у обоих — не в постройке (scenarios-c.md)
    expect(allMen(o.game.realm.provinces.items[HOME]).filter(m => sel.includes(m.index) && !theirs.includes(m.index)).every(m => m.building === 0)).toBe(true);
    expect(d.length).toBeLessThan(sel.length - mine.length); // число: расходятся только не вошедшие
  }, 300_000);
});

describe('вход в постройку в реальном режиме — c/hut-wait (45 с: дошли)', () => {
  it('рамка march → в хижину 462 → 1367 кадров → Escape: внутри 8 и у порта, и у эталона (состав — другой: ход людей в постройке)', async () => {
    const tr = trace(c39('hut-wait/trace.jsonl')), o = read(c39('hut-wait/exit.tsg'));
    if (!tr || !o) return;
    const app = await newGame();
    drag(app, MARCH[0], MARCH[1]);
    const sel = [...app.shell.prov!.selectedMen];
    const first = tr.find(f => Object.values(f.men).some(m => m.tribe === 0 && m.mode === 1))!; // число: mode 1 — в постройку
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: sel, building: 462 }); // число: хижина 462
    const entered = new Set<number>();
    const n = tr[tr.length - 1].f - first.f + 1;
    for (let k = 0; k < n; k++) { frames(app, 1); for (const m of allMen(prov(app))) if (m.building === 462) entered.add(m.index); } // число: хижина 462
    await leave(app);
    const inside = allMen(prov(app)).filter(m => m.building === 462).map(m => m.index); // число: хижина 462
    const oin = allMen(o.game.realm.provinces.items[HOME]).filter(m => m.building === 462).map(m => m.index); // число: хижина 462
    log(`С-hut-wait: порт — входили ${entered.size}, внутри при выходе ${inside.length} [${inside}]; эталон — внутри ${oin.length} [${oin}]`);
    // ✅ у эталона при выходе внутри 8 (мест 8; в последнем кадре трассы — 1 внутри и 13 в mode 1 status 2 — их впустил
    // ChangeToEmuMode до заполнения). У порта — тоже 8, но другие: у эталона вошедший в чужую хижину через ≈ 17 кадров выходит
    // (трасса: 1612 вошёл на 2742, на 2759 — mode 6 снаружи; входов за 45 с — 28), у порта сидит до конца ❓ — ход людей в
    // постройке (вне п. 12; assumptions-c.md, предложенный этап)
    expect([inside.length, oin.length]).toEqual([8, 8]); // число: HUT_ROOM_FOR_PEOPLE
  }, 900_000);
});
