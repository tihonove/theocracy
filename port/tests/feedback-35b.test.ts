// Этап 35, строка 14 «после миссии 1 караван не входит в провинцию» (stages/35-feedback-5/out/feedback-b.md). Тем же кодом
// страницы игры (AppSession, ввод — события мыши и клавиш):
//   (0) так в оригинале: приказ Tent отряду, время после выхода стоит — отряд не входит, пока не нажата Pause ✅ b35-tent-own
//       (в журнале эталона «Arrive …» только после Pause);
//   (1) дефект порта: отряд входит в свою провинцию палаткой в (0, 0) (Realm_EnterOwnProvince ✅ М4); у оригинала при входе в
//       провинцию FUN_0813c010 «Tent-Placer» ставит палатку у центра (спираль FUN_0813be60), а FUN_081ca040 выселяет людей
//       палатки и ставит рядом (FUN_081ce810). Порт оставлял палатку в углу за рамкой: «в провинции не появляется»; выход —
//       палатка с людьми снова отряд: «после возврата он снова там стоит».
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../src/app/session.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { menOf, readSave, saveGame, type GameState, type Man } from '../src/core/index.ts';
import { tentCenter } from '../src/economy/place.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { mapWindow, peopleOnScreen } from '../src/view/province/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB35B_STATES, FB35_ARMY, FB35_M1 } from '../states/built/feedback-35b.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { click, key } from './lib/port-saves.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const TENT = 52; // число: тип Tent (cBld_Tent::vslot3 = 0x34)
const HOME = 25; // число: Halls of Freedom
const VOID = 0xffff; // число: «без места»
const RIGHT = 2, ESC = 1; // число: правая кнопка мыши; eKeyCode Escape
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm (play_oracle.py PAUSE_BTN)
const ATTACK = { x: 393, y: 165 }; // число: кнопка 4 (Attack) окна команды отряду (play_oracle.py ATTACK_BTN)
const NEIGHBOUR = 15; // число: соседка 19 по дороге, нейтралы (7): из окна команды отряда в 19 Attack доступна у 15 и 22
const TENT_BTN = { x: 285, y: 165 }; // число: кнопка 2 (Tent) окна команды отряду: (0xb4 + 0x54, 0x78 + 0x1b) + середина
const DAY_US = 200_000; // число: шаг часов страницы, мкс (сутки Realm — msPerDay = 200 мс по умолчанию — за шаг)
const NEAR = 12; // число: клеток людей — «рядом с палаткой» (у эталона 24 человека — в пределах 7 клеток от места)
const ORACLE = join(workDir(), '35-feedback-5/b/oracle/tent-own2'); // эталон: stages/35-feedback-5/src/oracle-b/tent-own2.txt
const haveOracle = existsSync(join(ORACLE, 'before.tsg')) && existsSync(join(ORACLE, 'after.tsg'));

/** .tsg → слот 0 → Load → Realm (как человек). */
async function loaded(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); // число: внутри кнопки
  await app.settled();
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
  await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return app;
}
const stateOf = async (id: string): Promise<GameState> => cat.find(e => e.id === `built/${id}`)!.load(src);
const realm = (app: AppSession) => app.game!.state.save.game.realm;
const prov = (app: AppSession, i: number) => realm(app).provinces.items[i];
const townAt = (app: AppSession, p: number) => { const f = realm(app).crosses.items.find(c => c.province === p)!.fields; return { x: f[0], y: f[1] + 23 }; }; // число: верх карты Realm
const ownUnits = (app: AppSession) => realm(app).realmUnits.items.filter(u => u.fields[4] === 0); // число: поле 4 — племя; игрок 0
const tents = (app: AppSession, i: number) => prov(app, i).buildings.filter(b => b.type === TENT);
async function rclickTown(app: AppSession, p: number): Promise<void> { click(app, townAt(app, p), RIGHT); await app.settled(); app.tick(0); }
async function escape(app: AppSession): Promise<void> { key(app, ESC); await app.settled(); app.tick(0); }
/** Щелчок по своему отряду, правый клик по городу провинции — окно команды отряду. */
async function unitCmd(app: AppSession, p: number) {
  const u = ownUnits(app)[0].fields;
  click(app, { x: u[10], y: u[11] + 23 - 3 }); // число: точка отряда (поля 10, 11) + верх карты, чуть выше
  expect(app.shell.realmPanels?.sel?.length).toBe(1);
  await rclickTown(app, p);
  return app.shell.realmPanels?.unitCmd;
}
/** Время Realm: Pause → шаги часов, пока `until` не выполнится (не больше n) → Pause. */
function runTime(app: AppSession, n: number, until: () => boolean): void {
  click(app, PAUSE);
  for (let i = 0; i < n && !until(); i++) app.tick(DAY_US);
  click(app, PAUSE);
}
const armyOf = (men: readonly Man[], ids: ReadonlySet<number>) => men.filter(m => ids.has(m.index));
const dist = (m: Man, c: { x: number; y: number }) => Math.max(Math.abs(m.x - c.x), Math.abs(m.y - c.y));

describe('строка 14: после миссии 1 отряд входит в провинцию', () => {
  it('состояния воспроизведения — в каталоге (built/fb35-*)', () => {
    for (const b of FB35B_STATES) expect(BUILT_STATES).toContain(b);
    expect(FB35B_STATES.map(b => b.id)).toEqual(['fb35-m1-caravan', 'fb35-m1-tent']);
  });

  it.each(FB35B_STATES.map(b => b.id))('лаборатория: view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 120_000);

  it('сборка: М1 выиграна (19 у игрока, флаги — С12 ✅), отряд 24 бойцов ждёт в 19; после Tent — палатка в (0, 0), люди внутри', async () => {
    const c = await stateOf('fb35-m1-caravan'), g = c.save.game;
    expect(g.realm.provinces.items[FB35_M1].owner).toBe(0);
    expect([g.missions.missions[0].day, ...g.missions.missions[0].flags]).toEqual([519883, 1, 0, 0, 1, 0]); // число: ✅ С12 mhAfterExit
    const u = g.realm.realmUnits.items.filter(x => x.fields[4] === 0); // число: игрок
    expect(u.map(x => [menOf(x.men).length, x.cmds.items.at(-1)!.cls])).toEqual([[FB35_ARMY, 'cUCMDWait']]);
    const t = await stateOf('fb35-m1-tent'), p = t.save.game.realm.provinces.items[FB35_M1];
    expect(t.save.game.realm.realmUnits.items.filter(x => x.fields[4] === 0)).toEqual([]); // число: игрок
    expect(p.buildings.filter(b => b.type === TENT).map(b => [b.x, b.y, b.menInside])).toEqual([[0, 0, FB35_ARMY]]); // ✅ М4: (0, 0)
  }, 300_000);

  it('(0) так в оригинале: Tent отдан, Pause не нажата — отряд стоит, вход в 19 — своих нет; после Pause отряд вошёл', async () => {
    const app = await loaded(saveGame(await stateOf('fb35-m1-caravan')));
    const cmd = await unitCmd(app, FB35_M1);
    expect(cmd?.enabled).toEqual({ go: false, tent: true, trade: false, enter: false }); // в своей провинции, где стоит, — только Tent
    click(app, TENT_BTN);
    expect(ownUnits(app)[0].cmds.items.map(c => c.cls)).toEqual(['cUCMDTenting']);
    for (let i = 0; i < 20; i++) app.tick(DAY_US); // число: шагов — время стоит (после выхода из провинции)
    expect(ownUnits(app).length).toBe(1);
    const day0 = realm(app).day;
    runTime(app, 50, () => !ownUnits(app).length); // число: предел шагов часов
    expect(realm(app).day - day0).toBeLessThanOrEqual(2); // число: суток — вход в тот же город сразу
    expect(ownUnits(app)).toEqual([]);
    expect(tents(app, FB35_M1).map(b => [b.x, b.y, b.menInside])).toEqual([[0, 0, FB35_ARMY]]);
  }, 300_000);

  it('(1) вход в 19 после Tent: палатка у центра, 24 человека вышли из неё и стоят рядом; выход — отряда нет, люди в 19', async () => {
    const app = await loaded(saveGame(await stateOf('fb35-m1-tent')));
    const ids = new Set(tents(app, FB35_M1)[0].workers);
    expect(ids.size).toBe(FB35_ARMY);
    await rclickTown(app, FB35_M1);
    expect(app.shell).toMatchObject({ screen: 'game', province: FB35_M1 });
    expect(app.log.filter(e => e.type === 'missionStarted' && (e as { mission?: number }).mission === 1)).toEqual([]); // М1 выполнена — не запускается
    const p = prov(app, FB35_M1), [t] = tents(app, FB35_M1);
    expect([t.x, t.y]).not.toEqual([0, 0]);
    const c = tentCenter(p, provinceTerrain(app.res, p));
    expect(Math.max(Math.abs(t.x - c.x), Math.abs(t.y - c.y))).toBeLessThanOrEqual(NEAR);
    expect(t.menInside).toBe(0);
    const army = armyOf(menOf(p.men[0]), ids), door = { x: t.x * 3, y: (t.y + 1) * 3 }; // число: клетка людей у палатки (3x, 3(y + h/2))
    expect(army.length).toBe(FB35_ARMY);
    for (const m of army) { expect([m.building, m.voidPosReason]).toEqual([0, 3]); expect(dist(m, door)).toBeLessThanOrEqual(NEAR); } // число: 3 — «стоит»
    // камера к палатке — свои на экране (как человек докрутит)
    const cam = app.shell.prov!, win = mapWindow(cam.panel);
    const view = { x: door.x * 32 - (win.w >> 1), y: door.y * 10 - (win.h >> 1) }; // число: клетка людей 32×10 пикс. (ближний вид)
    expect(peopleOnScreen(p, view, win).filter(x => ids.has(x.man.index)).length).toBe(FB35_ARMY);
    await escape(app);
    expect(ownUnits(app)).toEqual([]); // палатка пуста — отряд не создан (у эталона «Unit Died»)
    expect(tents(app, FB35_M1)).toEqual([]);
    expect(armyOf(menOf(prov(app, FB35_M1).men[0]), ids).length).toBe(FB35_ARMY);
  }, 300_000);

  it('(1) подчинённые отряда в палатке выходят вслед за командиром (FUN_081cdb20 не разобран ❓ — порядок)', async () => {
    const app = await loaded(saveGame(await stateOf('fb35-m1-tent')));
    const [t] = tents(app, FB35_M1), l = prov(app, FB35_M1).men[0];
    const inTent = l.singles.filter(m => m.building === t.index), [leader, ...members] = inTent.slice(0, 3); // число: командир и двое
    l.singles = l.singles.filter(m => m !== leader && !members.includes(m));
    l.groups.push({ leader, members }); // отряд в памяти (в лагерь вошёл с командиром)
    await rclickTown(app, FB35_M1);
    for (const m of [leader, ...members]) expect([m.building, m.voidPosReason, m.x === VOID]).toEqual([0, 3, false]); // число: 3 — «стоит»
  }, 300_000);

  it('(1) вход в другую свою (25): Tent из 19 → 25, Pause — отряд дошёл; вход — палатка у центра 25, люди рядом', async () => {
    const app = await loaded(saveGame(await stateOf('fb35-m1-caravan')));
    const ids = new Set(menOf(ownUnits(app)[0].men).map(m => m.index));
    const cmd = await unitCmd(app, HOME);
    expect(cmd?.enabled.tent).toBe(true);
    click(app, TENT_BTN);
    runTime(app, 400, () => !ownUnits(app).length); // число: шагов — предел пути 19 → 25
    expect(ownUnits(app)).toEqual([]);
    await rclickTown(app, HOME);
    const [t] = tents(app, HOME), p = prov(app, HOME);
    expect([t.x, t.y]).not.toEqual([0, 0]);
    expect(armyOf(menOf(p.men[0]), ids).every(m => m.building === 0 && m.x !== VOID)).toBe(true);
  }, 300_000);

  it('(1) Attack на чужую соседку 19 — люди в точке входа, при входе — в провинции (путь бага №1, не палатка)', async () => {
    const app = await loaded(saveGame(await stateOf('fb35-m1-caravan')));
    const r = realm(app);
    expect(r.provinces.items[NEIGHBOUR].owner).not.toBe(0); // число: игрок 0
    const cmd = await unitCmd(app, NEIGHBOUR);
    expect(cmd?.enabled.enter).toBe(true);
    click(app, ATTACK);
    const at = () => r.provinces.items[NEIGHBOUR].enterPositions.some(e => menOf(e.men).some(m => m.tribe === 0)); // число: игрок
    runTime(app, 600, at); // число: шагов — предел пути
    expect(at()).toBe(true);
    await rclickTown(app, NEIGHBOUR);
    expect(app.shell).toMatchObject({ screen: 'game', province: NEIGHBOUR });
    expect(menOf(prov(app, NEIGHBOUR).men[0]).filter(m => m.x !== VOID).length).toBeGreaterThan(0);
  }, 300_000);

  it.skipIf(!haveOracle)('✅ эталон b35-tent-own2: палатка 24 бойцов в 25 → вход: центр (46;79), люди на тех же клетках и подклетках; выход — отряда нет', async () => {
    const before = new Uint8Array(readFileSync(join(ORACLE, 'before.tsg')));
    const after = readSave(new Uint8Array(readFileSync(join(ORACLE, 'after.tsg'))));
    const log = readFileSync(join(ORACLE, 'game.log'), 'utf8');
    const app = await loaded(before);
    const [t0] = tents(app, HOME), ids = new Set(t0.workers);
    expect([t0.x, t0.y, t0.menInside]).toEqual([0, 0, FB35_ARMY]); // ✅ before.tsg: палатка в (0, 0), 24 внутри
    await rclickTown(app, HOME);
    const p = prov(app, HOME);
    const c = tentCenter(p, provinceTerrain(app.res, p));
    expect(log).toContain(`Tent-Placer: center: (${c.x};${c.y})`); // число: ✅ «(46;79)»
    const pos = (men: readonly Man[]) => armyOf(men, ids).map(m => [m.index, m.x, m.y, m.unkF8 & 0xf]); // число: подклетка — младшие 4 бита +0xf8
    const port = pos(menOf(p.men[0]));
    await escape(app);
    expect(port).toEqual(pos(menOf(after.game.realm.provinces.items[HOME].men[0])));
    expect(ownUnits(app)).toEqual([]);
    expect(tents(app, HOME)).toEqual([]);
    expect(menOf(prov(app, HOME).men[0]).length).toBe(menOf(after.game.realm.provinces.items[HOME].men[0]).length);
  }, 300_000);
});
