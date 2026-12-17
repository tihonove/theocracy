// Этап 66, замечание 33 «когда караван приходит в провинцию, рабы остаются в палатке» (stages/66-feedback-14/out/research-33.md).
// Запись эталона f66-33-slaves-tent (сценарий stages/66-feedback-14/src/oracle33/slaves-tent.txt; выжимка — tests/data/
// feedback-66-33.json, пишет stages/66-feedback-14/src/digest33.ts; сохранения — work/66-feedback-14/oracle33/slaves-tent, вне git):
// 39 рабов 25 — в лагерь, Escape (отряд), «Go There And Enter» в 25, Pause — отряд вошёл палаткой (before.tsg) → вход в 25 →
// Escape (after.tsg). У эталона рабы при входе выходят из палатки и стоят у неё, при выходе отряда нет («Unit Died»).
// Порт до правки: место работы рабов (палатка-лагерь, cProvince::vslot60 при приказе «в здание») переживало палатку, новая
// палатка прихода получала тот же первый свободный номер — и при входе проходы работников (FUN_081ca040) возвращали рабов
// в неё. У оригинала палатка выхода «мертва» (FUN_081fa220: +0x19 = 1), хэндл на неё читается как 0 (FUN_080bb2f0) 📖 ✅.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { menOf, saveGame, type GameState, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { provinceLeave } from '../src/realm/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB66_CAMP_AT, FB66_SLAVES, FB66_STATES } from '../states/built/feedback-66.ts';
import { click, newGame, OWN_PROVINCE_AT } from './lib/port-saves.ts';
import { ctxOf } from './lib/realm.ts';

type WorkRef = { file: string; sha256: string };
type Rec = {
  id: string; home: number;
  before: { save: WorkRef; tent: { index: number; x: number; y: number; inside: number; assignedSlaves: number }; units: number[]; men: number[][] };
  after: { save: WorkRef; tents: number; units: number[]; men: number[][] };
  log: { arrived: number; arrive: string[]; tentPlacer: string[]; unitDied: number };
};
const REC = JSON.parse(readFileSync(new URL('./data/feedback-66-33.json', import.meta.url), 'utf8')) as Rec;
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const stateOf = async (id: string): Promise<GameState> => cat.find(e => e.id === `built/${id}`)!.load(src);
const HOME = 25, TENT = 52, SLAVE = 25, PLAYER = 0; // число: провинция, тип Tent, каста раба, племя игрока
const VOID = 0xffff, FROM_BUILDING = 2, STANDS = 3; // число: «без места»; причина +0xfc: 2 — вышел из постройки, 3 — стоит
const SUB = 0xf; // число: подклетка — младшие 4 бита +0xf8
const ESC = 1; // число: eKeyCode Escape
const FRAME_US = 83_334; // число: кадр провинции, мкс
const WALK_FRAMES = 600; // число: предел кадров — дойти до лагеря (у эталона — 25 с сценария)
const DAY_US = 200_000; // число: шаг часов страницы, мкс (сутки Realm — msPerDay = 200 мс по умолчанию)
const DAYS = 50; // число: предел шагов — вход в тот же город (у эталона — за сутки-двое)
const REALM_TOP = 23; // число: верх карты Realm в кадре
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm (сценарий эталона)
const TENT_BTN = { x: 285, y: 165 }; // число: кнопка 2 (Tent) окна команды отряду (сценарий эталона)
const haveOracle = workFileStatus(REC.before.save).status === 'ok' && workFileStatus(REC.after.save).status === 'ok';

/** .tsg → слот 0 → Load → Realm (как человек). */
async function loaded(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  expect(app.shell.screen).toBe('realm');
  return app;
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[HOME];
const ownUnits = (s: GameState) => s.save.game.realm.realmUnits.items.filter(u => u.fields[4] === PLAYER).map(u => menOf(u.men).length); // число: поле 4 — племя
const slavesOf = (men: readonly Man[]) => FB66_SLAVES.map(i => men.find(m => m.index === i)!);
/** Вход в 25 правым щелчком и Escape; люди — сразу после входа и после выхода. */
async function enterAndLeave(app: AppSession): Promise<{ inside: Man[]; tentsIn: number[] }> {
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
  const p = prov(app), inside = slavesOf(menOf(p.men[PLAYER])).map(m => ({ ...m }));
  const tentsIn = p.buildings.filter(b => b.type === TENT).map(b => b.menInside);
  app.input({ kind: 'key', code: ESC, qualifier: 0 }); app.tick(0); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return { inside, tentsIn };
}
const placed = (men: readonly Man[]) => men.map(m => [m.index, m.x, m.y, m.unkF8 & SUB, m.building, m.voidPosReason, m.workBuilding ?? -1]);

describe('замечание 33: рабы каравана при входе в свою провинцию выходят из палатки', () => {
  it('состояния воспроизведения — в каталоге (built/fb66-*); рабы — те, что в записи эталона', () => {
    for (const b of FB66_STATES) expect(BUILT_STATES).toContain(b);
    expect(FB66_STATES.map(b => b.id)).toEqual(['fb66-slaves-unit', 'fb66-caravan-slaves', 'fb66-lamas-alone', 'fb66-lamas-driver']); // 34 — этап 66, ламы
    expect(REC.before.men.map(r => r[0])).toEqual(FB66_SLAVES);
  });

  it.each(FB66_STATES.map(b => b.id))('лаборатория: view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 300_000);

  it('сборка: отряд 39 рабов ждёт в 25, место работы (лагерь) снято — палатка выхода «мертва» (FUN_081fa220, FUN_080bb2f0) 📖', async () => {
    const s = await stateOf('fb66-slaves-unit');
    expect(ownUnits(s)).toEqual([FB66_SLAVES.length]);
    const u = s.save.game.realm.realmUnits.items.find(x => x.fields[4] === PLAYER)!; // число: поле 4 — племя
    expect(menOf(u.men).map(m => [m.index, m.caste, m.workBuilding])).toEqual(FB66_SLAVES.map(i => [i, SLAVE, 0]));
    expect(s.save.game.realm.provinces.items[HOME].buildings.filter(b => b.type === TENT)).toEqual([]);
  }, 300_000);

  it('✅ караван пришёл (fb66-caravan-slaves = before.tsg эталона): палатка (0, 0), 39 рабов внутри, место работы 0, отряда нет', async () => {
    const s = await stateOf('fb66-caravan-slaves'), p = s.save.game.realm.provinces.items[HOME];
    const tents = p.buildings.filter(b => b.type === TENT);
    expect(tents.map(t => [t.x, t.y, t.menInside, t.assignedMen[SLAVE]])).toEqual([[REC.before.tent.x, REC.before.tent.y, REC.before.tent.inside, REC.before.tent.assignedSlaves]]);
    expect(ownUnits(s)).toEqual(REC.before.units);
    const men = new Map(menOf(p.men[PLAYER]).map(m => [m.index, m]));
    // [номер, каста, постройка, место работы, x, y, причина]; постройка — палатка (номер у эталона 714, у порта — свой ❓)
    expect(REC.before.men.map(r => { const m = men.get(r[0])!; return [m.index, m.caste, m.building === tents[0].index ? REC.before.tent.index : m.building, m.workBuilding, m.x, m.y, m.voidPosReason]; }))
      .toEqual(REC.before.men);
    expect(REC.before.men.every(r => r[3] === 0 && r[4] === VOID && r[6] === FROM_BUILDING)).toBe(true);
  }, 300_000);

  it('✅ вход в 25: рабы вне палатки, стоят (причина 3), клетки и подклетки = after.tsg; выход — палатки и отряда нет', async () => {
    const app = await loaded(saveGame(await stateOf('fb66-caravan-slaves')));
    const { inside, tentsIn } = await enterAndLeave(app);
    expect(tentsIn).toEqual([0]); // палатка у центра пуста
    expect(inside.every(m => m.building === 0 && m.voidPosReason === STANDS && m.x !== VOID)).toBe(true);
    expect(placed(inside)).toEqual(REC.after.men);
    expect(prov(app).buildings.filter(b => b.type === TENT).length).toBe(REC.after.tents);
    expect(ownUnits(app.game!.state)).toEqual(REC.after.units);
    expect(REC.log).toMatchObject({ arrived: 1, unitDied: 2, tentPlacer: ['Tent-Placer: center: (46;79)', 'Tent-Placer: center: (46;79)'] }); // число: ✅ журнал
  }, 300_000);

  it('страница игры, путь человека: лагерь, 39 рабов правым щелчком в палатку, кадры → Escape → Go There And Enter, Pause → вход: рабы вне палатки', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore());
    await newGame(app);
    const send = (c: object) => { app.game!.runner.send(c as never); app.tick(0); };
    send({ type: 'build', tribe: PLAYER, province: HOME, building: TENT, ...FB66_CAMP_AT });
    const camp = prov(app).buildings.at(-1)!;
    expect([camp.type, camp.x, camp.y]).toEqual([TENT, FB66_CAMP_AT.x, FB66_CAMP_AT.y]);
    const men = [...FB66_SLAVES];
    send({ type: 'manSelect', tribe: PLAYER, province: HOME, men });
    send({ type: 'manToBuilding', tribe: PLAYER, province: HOME, men, building: camp.index, flag: true });
    const inCamp = () => slavesOf(menOf(prov(app).men[PLAYER])).filter(m => m.building === camp.index).length;
    for (let k = 0; k < WALK_FRAMES && inCamp() < men.length; k++) app.tick(FRAME_US);
    expect(inCamp()).toBe(men.length);
    expect(slavesOf(menOf(prov(app).men[PLAYER])).every(m => m.workBuilding === camp.index)).toBe(true); // приказ «в здание» — место работы (cProvince::vslot60)
    app.input({ kind: 'key', code: ESC, qualifier: 0 }); app.tick(0); await app.settled(); app.tick(0);
    const s = app.game!.state;
    expect(ownUnits(s)).toEqual([men.length]);
    const u = s.save.game.realm.realmUnits.items.find(x => x.fields[4] === PLAYER)!; // число: поле 4 — племя
    expect(menOf(u.men).every(m => m.workBuilding === 0)).toBe(true); // до правки — номер лагеря
    const f = u.fields;
    click(app, { x: f[10], y: f[11] + REALM_TOP - 3 }); // число: точка отряда (поля 10, 11) + верх карты, чуть выше
    click(app, { x: OWN_PROVINCE_AT.x, y: OWN_PROVINCE_AT.y + 3 }, 2); await app.settled(); app.tick(0); // число: правый щелчок по 25
    click(app, TENT_BTN);
    click(app, PAUSE);
    for (let k = 0; k < DAYS && ownUnits(s).length; k++) app.tick(DAY_US);
    click(app, PAUSE);
    expect(ownUnits(s)).toEqual([]);
    const { inside, tentsIn } = await enterAndLeave(app);
    expect(tentsIn).toEqual([0]); // до правки — 39: новая палатка получила номер лагеря, рабы вернулись в неё
    expect(inside.every(m => m.building === 0 && m.voidPosReason === STANDS && m.x !== VOID)).toBe(true);
    expect(ownUnits(app.game!.state)).toEqual([]);
  }, 300_000);

  it.skipIf(!haveOracle)('✅ эталон: Load before.tsg → вход → выход — рабы на тех же клетках, что в after.tsg (путь входа)', async () => {
    const app = await loaded(new Uint8Array(readFileSync(workFileStatus(REC.before.save).path)));
    const { inside } = await enterAndLeave(app);
    expect(placed(inside)).toEqual(REC.after.men);
    expect(ownUnits(app.game!.state)).toEqual(REC.after.units);
  }, 300_000);

  it('📖 выход из провинции: хэндлы на палатку выхода обнуляются у всех людей (и у назначенного в лагерь, но не вошедшего)', async () => {
    const s = await stateOf('fb66-slaves-unit'), p = s.save.game.realm.provinces.items[HOME];
    // лагерь заново, двое рабов: один внутри, второй назначен (место работы — лагерь), но ещё идёт
    const [a, b] = p.men[PLAYER].singles.filter(m => m.caste === SLAVE && !m.workBuilding);
    const tent = { ...p.buildings[0], type: TENT, index: 4000, x: 10, y: 10, workers: [a.index], menInside: 1, assignedMen: p.buildings[0].assignedMen.map(() => 0), underConstruction: 0 }; // число: свободный хэндл и клетка
    tent.assignedMen[SLAVE] = 2; // число: двое назначены
    p.buildings.push(tent);
    a.building = tent.index; a.workBuilding = tent.index; b.workBuilding = tent.index; b.unk100 = tent.index;
    const ctx = ctxOf(s);
    provinceLeave(s, HOME, ctx);
    expect(p.buildings.filter(x => x.type === TENT)).toEqual([]);
    expect([a.workBuilding, b.workBuilding, b.unk100]).toEqual([0, 0, 0]);
    expect(ownUnits(s)).toEqual([FB66_SLAVES.length, 1]); // число: прежний отряд и новый из одного раба
  }, 300_000);
});
