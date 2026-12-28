// Этап 37, замечания человека 17 и 18 (stages/37-feedback-7/out/feedback.md): «построил школу строителей — в ней остались
// строившие; не могу выгнать людей — не работает кнопка выхода из здания / уменьшения числа рабов». Тем же кодом страницы
// игры (AppSession, ввод — события мыши и клавиш), как играет человек, и против записи эталона e37-school
// (stages/37-feedback-7/src/oracle/school.txt: новая партия → School1 (240, 470) → «+» ×20 → Realm → «… has built» → вход
// → save00; снова вход → «+» ×3 → «−» → tkhg → save01; кадры plus3 / minus1 / tkhg: внутри 3 → 2 → 0):
//   17. Building_ConstructStep 0x81b65f0 снимает строителей с работы, но они остаются внутри (+0xe9); при входе в провинцию
//       оригинал выселяет всех из построек (FUN_081ca040) и ставит у постройки (FUN_081ce810). БАГ ПОРТА: выселял только из
//       палаток — снятые сидели внутри навсегда ✅ e37-school save00 (школа пуста, 20 рабов рядом), place-s3-built R (этап 7);
//   18. «−» cVOBldMIB (труба 0x1c) — у порта assignWorkers −1: снимал назначенного, а внутри никто не выходил (у снятых с работы
//       «−» не делал ничего); выход всех (tkhg, 0xdb → leaveBuilding) — без исполнителя (unhandled); «выйти» с флагом не
//       снимало с работы (Man_ProcessUserCommand 0x80a9461: prov vslot 0xfc) — вышедший шёл обратно. БАГИ ПОРТА ✅ e37-school.
// Нет записи эталона — сверка с ней пропускается (проверки вводом остаются).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { mibDismissMan } from '../src/app/economy-panels.ts';
import { BUILDING_TYPES, insideCountOf, insideOf, menOf, readSave, saveGame, type Building, type Man, type Province, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL, BLDSEL_PANEL, BUILD_PANEL } from '../src/view/panels/province/index.ts';
import { workDir } from './lib/data.ts';
import { restSide } from './lib/side-rest.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB37_BUILDERS, FB37_SCHOOL, FB37_STATES, FB37_STUDENTS } from '../states/built/feedback-37.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const SLAVE = 25; // число: каста раба
const VOID = 0xffff; // число: места нет
const RIGHT = 2; // число: правая кнопка мыши
const KEY_ENTER = 0x48, KEY_ESC = 1; // число: eKeyCode Return, Escape
// точки ввода — те же, что у эталона (stages/37-feedback-7/src/oracle/school.txt)
const BUILD_BTN = { x: 371, y: 13 }, PLACE = { x: 240, y: 470 }, SITE = { x: 291, y: 422 }; // число: экран 800 × 600
const PAUSE = { x: 277, y: 13 }, HOME_ON_REALM = { x: 421, y: 352 }; // число: кнопка Pause, 25 на карте Realm
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1 (0-oracle load.txt)
const WALK = 360, STUDY_WALK = 180, OUT = 36; // число: кадров — 30 с (стройщики), 15 с (ученики), 3 с (выход) — как паузы эталона
const MAX_DAYS = 1000; // число: предел суток до готовности
const US_PER_MS = 1000; // число: мкс в мс
const MIB_ADD = 'mib-202', MIB_SUB = 'mib-203'; // число: cVOBldMIB, третий слот (раб): 0xc6 + 2·2 «+», 0xc7 + 2·2 «−»

function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const schoolOf = (p: Province): Building => p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!;
const region = (app: AppSession, panel: typeof BLD_PANEL, id: string) => { restSide(app); return panelRegions(panel, app.panelCtx()!).find(r => r.id === id); };
const press = (app: AppSession, id: string) => { const r = region(app, BLD_PANEL, id); expect(r, id).toBeDefined(); click(app, center(r!.rect)); };
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
/** Внутри школы и назначено рабов. */
const school = (app: AppSession) => { const b = schoolOf(prov(app)); return { inside: insideCountOf(b), assigned: b.assignedMen[SLAVE] }; }; // этап 50, п. 16: слоты с дырами — считаем занятые
const unhandled = (app: AppSession) => app.log.filter(e => e.type === 'unhandled');

function oracleSave(name: 'save00' | 'save01'): SaveData | null {
  const f = join(workDir(), '0-oracle/runs/e37-school/save', `${name}.tsg`);
  return existsSync(f) ? readSave(new Uint8Array(readFileSync(f))) : null;
}

/** Новая партия, Ok заставки — провинция 25. */
async function newGame(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER);
  await app.settled(); app.tick(0);
  return app;
}
/** Время Realm до готовности школы: Pause (пуск), сутки, Pause. */
function untilBuilt(app: AppSession) {
  click(app, PAUSE);
  for (let d = 0; d < MAX_DAYS && schoolOf(prov(app)).underConstruction; d++) app.tick(app.game!.state.save.game.realm.msPerDay * US_PER_MS);
  click(app, PAUSE);
  expect(schoolOf(prov(app)).underConstruction).toBe(0);
}
async function enter(app: AppSession) {
  click(app, HOME_ON_REALM, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
}

describe('строка 17: построил школу — строители внутри; при входе они выходят (FUN_081ca040) ✅ e37-school', () => {
  it('вводом, как эталон: School1 → (240, 470) → «+» ×20 → 30 с → Realm → готово → вход: школа пуста, 20 рабов рядом, сняты с работы', async () => {
    const app = await newGame();
    click(app, BUILD_BTN);
    click(app, center(region(app, BUILD_PANEL, 'build-19')!.rect)); // Small School (School1)
    click(app, center(region(app, BLDSEL_PANEL, 'bldsel-19')!.rect)); // выбор касты — как у эталона (673, 207)
    app.input({ kind: 'move', ...PLACE }); app.tick(0);
    click(app, PLACE); app.game!.runner.stepBy(0);
    const b = schoolOf(prov(app));
    expect([b.x, b.y]).toEqual([FB37_SCHOOL.x, FB37_SCHOOL.y]);
    click(app, SITE);
    expect(app.shell.prov!.selectedBuilding).toBe(b.index);
    for (let k = 0; k < FB37_BUILDERS; k++) { press(app, MIB_ADD); app.tick(FRAME); } // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра; два «+» без кадра — один назначенный (✅ pipe12 A)
    app.game!.runner.stepBy(0);
    const builders = allMen(prov(app)).filter(m => m.workBuilding === b.index).map(m => m.index);
    expect(builders.length).toBe(FB37_BUILDERS);
    frames(app, WALK);
    expect(b.workers.length).toBeGreaterThan(0); // вошли
    key(app, KEY_ESC); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    untilBuilt(app);
    // Building_ConstructStep: школа ничего не делает и не берёт — сняты все (у эталона assignedMen пуст ✅); внутри — остались
    expect(b.assignedMen[SLAVE]).toBe(0);
    const inSchool = b.workers.slice(); // в школе на момент готовности (носильщики, шедшие к складу, у порта — в складе ❓)
    expect(inSchool.length).toBeGreaterThan(0);
    expect(allMen(prov(app)).filter(m => builders.includes(m.index)).every(m => !m.workBuilding)).toBe(true);
    await enter(app);
    const p = prov(app), men = allMen(p).filter(m => builders.includes(m.index));
    expect(b.workers).toEqual([]); // до правки: inSchool внутри навсегда
    expect(b.menInside).toBe(0);
    expect(men.every(m => m.building === 0 && m.x !== VOID && !m.workBuilding)).toBe(true);
    // ✅ эталон save00 (после входа и выхода): школа пуста, все 20 сняты с работы и вне построек; вышедшие из школы встают
    // в те же клетки (и подклетки), в том же порядке (по списку племени), что и у эталона — FUN_081ce810 от постройки
    const o = oracleSave('save00');
    if (o) {
      const op = o.game.realm.provinces.items[HOME], os = schoolOf(op);
      expect([os.workers.length, os.assignedMen[SLAVE], os.underConstruction]).toEqual([0, 0, 0]);
      const om = allMen(op).filter(m => builders.includes(m.index));
      expect(om.length).toBe(FB37_BUILDERS);
      expect(om.every(m => m.building === 0 && !m.workBuilding)).toBe(true);
      const cell = (m: Man) => `${m.x},${m.y},${m.unkF8 & 0xf}`; // число: подклетка — младшие 4 бита +0xf8
      const port = allMen(p).filter(m => inSchool.includes(m.index)).map(cell); // по списку племени
      const orig = om.map(cell).slice(0, port.length);
      process.stderr.write(`\nстрока 17: вышли из школы ${port.length}; клетки как у эталона: ${port.filter((c, i) => c === orig[i]).length} из ${port.length}\n`);
      expect(port).toEqual(orig);
    }
    // панель школы: внутри 0, кнопки выхода (tkhg) нет — как кадр school-panel эталона
    click(app, SITE);
    expect(app.shell.prov!.selectedBuilding).toBe(b.index);
    expect(region(app, BLD_PANEL, 'bld-tkhg')).toBeUndefined();
    expect(unhandled(app)).toEqual([]);
  }, 600_000);
});

/** «До» части 18: сохранение эталона save00 (школа пуста, вход) или, без записи, — состояние каталога fb37-school-built. */
async function before18(state?: string): Promise<AppSession> {
  const o = join(workDir(), '0-oracle/runs/e37-school/save/save00.tsg');
  const bytes = existsSync(o) && !state ? new Uint8Array(readFileSync(o)) : saveGame(await cat.find(e => e.id === `built/${state ?? 'fb37-school-built'}`)!.load(src));
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  await enter(app);
  const v = app.shell.prov!.view, b = schoolOf(prov(app));
  click(app, { x: b.x * 96 + 48 - (b.y & 1 ? 48 : 0) + 96 - v.x, y: (b.y + 1) * 30 - v.y + 30 }); // число: центр клетки (x + 1, y + 1) следа ближнего вида
  expect(app.shell.prov!.selectedBuilding).toBe(b.index);
  return app;
}
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());

describe('строка 18: «−» и выход всех из школы ✅ e37-school (кадры plus3 / minus1 / tkhg: внутри 3 → 2 → 0)', () => {
  it('«+» ×3, 15 с → 3 внутри; «−» → 2 (вышедший снят с работы, не возвращается); tkhg → 0, никого не назначено', async () => {
    const app = await before18();
    for (let k = 0; k < FB37_STUDENTS; k++) { press(app, MIB_ADD); app.tick(FRAME); } // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра; два «+» без кадра — один назначенный (✅ pipe12 A)
    frames(app, STUDY_WALK);
    expect(school(app)).toEqual({ inside: 3, assigned: 3 }); // ✅ кадр plus3: «3»
    const b = schoolOf(prov(app));
    const out1 = insideOf(b)[0];
    press(app, MIB_SUB);
    frames(app, OUT);
    expect(school(app)).toEqual({ inside: 2, assigned: 2 }); // ✅ кадр minus1: «2»
    const m1 = allMen(prov(app)).find(m => m.index === out1)!;
    expect([m1.building, m1.workBuilding]).toEqual([0, 0]); // первый внутри (список +0x94) — вышел и снят
    frames(app, STUDY_WALK);
    expect(school(app)).toEqual({ inside: 2, assigned: 2 }); // не вернулся
    const students = insideOf(b); // этап 50: без дыр
    expect(region(app, BLD_PANEL, 'bld-tkhg')).toBeDefined();
    press(app, 'bld-tkhg');
    frames(app, OUT);
    expect(school(app)).toEqual({ inside: 0, assigned: 0 }); // ✅ кадр tkhg: «0»; save01: assignedMen пуст
    for (const i of students) expect(allMen(prov(app)).find(m => m.index === i)).toMatchObject({ building: 0, workBuilding: 0 });
    frames(app, STUDY_WALK);
    expect(school(app)).toEqual({ inside: 0, assigned: 0 });
    expect(unhandled(app)).toEqual([]);
    const o = oracleSave('save01');
    if (o) {
      const os = schoolOf(o.game.realm.provinces.items[HOME]);
      expect([os.workers.length, os.assignedMen.reduce((a, x) => a + x, 0)]).toEqual([0, 0]); // число: никого
      expect(allMen(o.game.realm.provinces.items[HOME]).filter(m => m.caste === SLAVE && (m.building || m.workBuilding)).length).toBe(0); // число: все рабы вне построек и без работы
    }
  }, 600_000);

  it('«−» у назначенного, который ещё идёт к школе: снят с работы и стоит (cProvince::vslot63 0x81d4310 → труба 0x1c: vslot 0xfc + Man_CmdStop)', async () => {
    const app = await before18();
    press(app, MIB_ADD);
    app.tick(FRAME); // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра
    const b = schoolOf(prov(app));
    const m = allMen(prov(app)).find(x => x.workBuilding === b.index)!;
    expect(m.building).toBe(0);
    press(app, MIB_SUB);
    frames(app, 1);
    expect(school(app)).toEqual({ inside: 0, assigned: 0 });
    expect(m.workBuilding).toBe(0);
    frames(app, STUDY_WALK);
    expect(m.building).toBe(0); // не дошёл и не вошёл
    expect(school(app)).toEqual({ inside: 0, assigned: 0 });
  }, 600_000);

  it('«−» у назначенного, который идёт к школе (правый щелчок «в здание» — Man_CmdToBuilding): снят с работы и остановлен — дальше не идёт (Man_CmdStop(1))', async () => {
    const app = await before18();
    const b = schoolOf(prov(app));
    const cx = b.x * 3, cy = b.y * 3; // число: клетка людей у школы (клетка карты = 3 клетки людей)
    const far = allMen(prov(app)).filter(x => x.caste === SLAVE && x.building === 0 && x.x !== VOID && !x.workBuilding && x.cur[0] > 0)
      .sort((a, c) => (Math.abs(c.x - cx) + Math.abs(c.y - cy)) - (Math.abs(a.x - cx) + Math.abs(a.y - cy)))[0]!;
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: [far.index], building: b.index }); // приказ «в здание»
    frames(app, OUT);
    const p0 = { x: far.x, y: far.y };
    frames(app, OUT);
    expect({ x: far.x, y: far.y }).not.toEqual(p0); // идёт
    expect([far.building, far.workBuilding, school(app).assigned]).toEqual([0, b.index, 1]);
    press(app, MIB_SUB); // vslot63: назначенный не внутри → труба 0x1c: снять (vslot 0xfc) и стоп
    frames(app, 2);
    expect([far.workBuilding, school(app).assigned]).toEqual([0, 0]);
    const p1 = { x: far.x, y: far.y };
    frames(app, STUDY_WALK);
    expect(far.building).toBe(0);
    expect(Math.abs(far.x - p1.x) + Math.abs(far.y - p1.y)).toBeLessThanOrEqual(2); // число: стоит (не больше шага, начатого до стопа)
  }, 600_000);

  // этап 39 (Б, п. 14): у оригинала 794, зажатый пятью людьми и тремя клетками следа школы, по «+» назначен, но запрос пути —
  // отказ (FUN_08153360: след цели — тоже преграда), и 30 с стоит ✅ b39-boxed (память игры). «Внутри» в save01 e37-plus1 — после
  // выхода из провинции (доигрывание приказа «в здание» при выходе), не в провинции; было ✅-утверждение этапа 37 «входит за 15 с».
  it('«+» ×1: раб 794, со всех сторон зажатый людьми и следом школы, назначен, но стоит (запрос пути — отказ) ✅ b39-boxed', async () => {
    const app = await before18();
    press(app, MIB_ADD);
    app.tick(FRAME); // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра
    const b = schoolOf(prov(app));
    const m = allMen(prov(app)).find(x => x.workBuilding === b.index)!;
    expect(m.index).toBe(794); // число: первый свободный по списку — как у эталона e37-plus1
    const at = { x: m.x, y: m.y };
    frames(app, STUDY_WALK);
    expect([m.building, m.workBuilding, m.x, m.y]).toEqual([0, b.index, at.x, at.y]); // ✅ b39-boxed: 30 с на (116, 239)
    const o = join(workDir(), '39-province-enter/b/b39-boxed.json');
    if (existsSync(o)) {
      const t = JSON.parse(readFileSync(o, 'utf8')).track794 as unknown[][];
      expect(t.at(-1)!.slice(2, 6)).toEqual([at.x, at.y, 0, b.index]); // x, y, в постройке, место работы — через 30 с
      expect(t.every(r => r[8] === 4)).toBe(true); // число: состояние запроса пути (+0x14c) — 4, отказ
    }
  }, 600_000);

  it('«−», когда некого убирать, — ничего (у оригинала Notify просто выходит)', async () => {
    const app = await before18();
    const before = JSON.stringify(schoolOf(prov(app)));
    press(app, MIB_SUB);
    frames(app, 1);
    expect(JSON.stringify(schoolOf(prov(app)))).toBe(before);
    expect(unhandled(app)).toEqual([]);
  }, 600_000);
});

describe('кого убирает «−» (cVOBldMIB::Notify 0x80e1f70 → mibDismissMan)', () => {
  const man = (index: number, caste: number, building: number, workBuilding: number, hp = 50) => // число: hp живого
    ({ index, caste, building, workBuilding, tribe: 0, cur: [hp], doing: 0 }) as unknown as Man;
  const bld = (workers: number[]) => ({ index: 7, tribe: 0, workers }) as unknown as Building; // число: хэндл
  const p = (singles: Man[]) => ({ men: [{ groups: [], singles }] }) as unknown as Province;
  it('сначала — первый внутри этой касты (список +0x94), даже снятый с работы; не той касты — мимо', () => {
    const a = man(1, SLAVE, 7, 0), b = man(2, 8, 7, 7), c = man(3, SLAVE, 7, 7); // число: номера и касты примера
    expect(mibDismissMan(p([a, b, c]), bld([2, 1, 3]), SLAVE)).toBe(1); // число: первый раб по списку постройки
    expect(mibDismissMan(p([a, b, c]), bld([2, 3, 1]), SLAVE)).toBe(3);
  });
  it('внутри никого — первый живой одиночка касты, назначенный сюда и не внутри (vslot63); нет — null', () => {
    const dead = man(4, SLAVE, 0, 7, 0), other = man(5, SLAVE, 0, 9), walk = man(6, SLAVE, 0, 7), walk2 = man(8, SLAVE, 0, 7); // число: примеры
    expect(mibDismissMan(p([dead, other, walk, walk2]), bld([]), SLAVE)).toBe(6);
    expect(mibDismissMan(p([dead, other]), bld([]), SLAVE)).toBeNull();
    const inHere = man(9, SLAVE, 7, 7); // число: пример — +0xe9 = постройка, но не в списке +0x94: vslot63 смотрит +0xe9 — не он
    expect(mibDismissMan(p([inHere]), bld([]), SLAVE)).toBeNull();
  });
});

describe('выход с флагом снимает с работы (Man_ProcessUserCommand 0x80a9461), «идти» — тоже (FUN_081c0fb0, этап 39)', () => {
  // этап 39 (Б, п. 13в): «идти» — труба 0x12 FUN_081c0fb0: каждому выделенному prov vslot 0xfc (снять с работы) ДО приказа 📖
  // ✅ b39-carrier (носильщик после «идти» — без работы); было ❓ «остаётся назначен»
  it('ученик внутри (fb37-school-students): «идти» (manMove; выход ставит MoveTo порта) — выходит и снят с работы (FUN_081c0fb0)', async () => {
    const app = await before18('fb37-school-students');
    const b = schoolOf(prov(app));
    expect(school(app)).toEqual({ inside: FB37_STUDENTS, assigned: FB37_STUDENTS });
    const m = allMen(prov(app)).find(x => x.index === insideOf(b)[0])!;
    // этап 39: вернувшийся при входе в постройку проходом работников стоит «нигде» (−1, −1) ✅ трасса s6 — цель от клетки школы
    app.game!.runner.send({ type: 'manMove', tribe: 0, province: HOME, men: [m.index], x: b.x * 3 + 6, y: b.y * 3 + 12 }); // число: клетка людей рядом со школой
    frames(app, 2);
    expect(m.building).toBe(0); // вышел
    expect(m.workBuilding).toBe(0); // снят приказом «идти» (до этапа 39 — оставался назначен)
    expect(b.assignedMen[SLAVE]).toBe(FB37_STUDENTS - 1);
  }, 600_000);
  it('выход без флага (manLeave flag: false) — вышел, но с работы не снят (0x80a9461: vslot 0xfc только при флаге)', async () => {
    const app = await before18('fb37-school-students');
    const b = schoolOf(prov(app));
    const m = allMen(prov(app)).find(x => x.index === insideOf(b)[0])!;
    app.game!.runner.send({ type: 'manLeave', tribe: 0, province: HOME, men: [m.index], flag: false });
    frames(app, 2);
    expect([m.building, m.workBuilding, b.assignedMen[SLAVE]]).toEqual([0, b.index, FB37_STUDENTS]);
  }, 600_000);
  it('manDismiss мёртвого — ничего (труба 0x1c: только живой, hp > 0 и не умирает)', async () => {
    const app = await before18();
    const b = schoolOf(prov(app));
    const m = allMen(prov(app)).find(x => x.caste === SLAVE && x.building === 0 && x.x !== VOID && !x.workBuilding && x.cur[0] > 0)!;
    m.workBuilding = b.index; b.assignedMen[SLAVE]++; m.cur[0] = 0; // правка полей: назначенный, вне школы, мёртвый
    app.game!.runner.send({ type: 'manDismiss', tribe: 0, province: HOME, man: m.index });
    app.game!.runner.stepBy(0);
    expect([m.workBuilding, b.assignedMen[SLAVE]]).toEqual([b.index, 1]);
  }, 600_000);
  it('leaveBuilding в Realm (провинция не открыта) — отвергнут, ученики внутри', async () => {
    const app = await before18('fb37-school-students');
    key(app, KEY_ESC); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    const b = schoolOf(prov(app));
    const n0 = unhandled(app).length;
    app.game!.runner.send({ type: 'leaveBuilding', tribe: 0, province: HOME, building: b.index });
    app.game!.runner.stepBy(0);
    expect(unhandled(app).slice(n0).map(e => (e as { reason?: string }).reason)).toEqual(['battle: the province is not open']);
    expect(b.workers.length).toBe(FB37_STUDENTS);
  }, 600_000);
  it('выход с флагом (manLeave, кнопка человека в панели людей cVOBldMen) — вышел и снят с работы', async () => {
    const app = await before18('fb37-school-students');
    const b = schoolOf(prov(app));
    const m = allMen(prov(app)).find(x => x.index === insideOf(b)[0])!;
    app.game!.runner.send({ type: 'manLeave', tribe: 0, province: HOME, men: [m.index], flag: true });
    frames(app, 2);
    expect([m.building, m.workBuilding, b.assignedMen[SLAVE]]).toEqual([0, 0, FB37_STUDENTS - 1]);
  }, 600_000);
});

describe('состояния воспроизведения (каталог, лаборатория)', () => {
  it('в каталоге', () => { for (const b of FB37_STATES) expect(BUILT_STATES).toContain(b); });
  it('fb37-school-built: в Realm строители внутри школы и сняты с работы; адрес со входом — школа пуста, они у школы', async () => {
    const s0 = await cat.find(e => e.id === 'built/fb37-school-built')!.load(src);
    const b0 = schoolOf(s0.save.game.realm.provinces.items[HOME]);
    expect(b0.underConstruction).toBe(0);
    expect(b0.workers.length).toBeGreaterThan(0);
    expect(b0.assignedMen[SLAVE]).toBe(0);
    const inside = [...b0.workers];
    const addr = `view=play&state=built/fb37-school-built&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`;
    const s = await openSession(cat, src, parseAddress(addr));
    const p = s.state.save.game.realm.provinces.items[HOME], b = schoolOf(p);
    expect(b.workers).toEqual([]);
    for (const i of inside) expect(allMen(p).find(m => m.index === i)).toMatchObject({ building: 0 });
    process.stderr.write(`\nадрес строки 17: ${addr}\n`);
  }, 300_000);
  it('fb37-school-students: 3 ученика внутри и назначены; при входе остаются', async () => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/fb37-school-students&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`));
    const b = schoolOf(s.state.save.game.realm.provinces.items[HOME]);
    expect([b.workers.length, b.assignedMen[SLAVE]]).toEqual([FB37_STUDENTS, FB37_STUDENTS]);
  }, 300_000);
  it.each(FB37_STATES.map(b => b.id))('view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 300_000);
});
