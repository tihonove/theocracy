// Этап 39, реализатор Б (stages/39-province-enter/out/feedback-b.md): пункты 15 (здания при смене владельца), 13 (снятие с
// работы и «+» касты), 14 («зажат ли»). Записи эталона — work/0-oracle/runs/b39-* (сценарии stages/39-province-enter/src/oracle-b/,
// манифест out/manifest-oracle-b.sha256); нет записи — сверка с ней пропускается.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../src/app/session.ts';
import { BUILDING_TYPES, insideOf, readSave, type Building, type GameState, type Province, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { changeOwner, setBuildingTribe, transferTribe } from '../src/realm/province.ts';
import { click } from './lib/port-saves.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB39B_INSIDE, FB39B_STATES } from '../states/built/feedback-39b.ts';
import { workDir } from './lib/data.ts';
import { ctxOf, hallIndex, start, typeId } from './lib/economy.ts';

const files = diskFiles();
const NEUTRAL_BLD = 10; // число: племя Tent/RoadStone после FUN_081b0680
const RUNS = join(workDir(), '0-oracle/runs');

/** Здание типа `name` в провинции (копия первого здания с новым типом и номером — только для проверки племени). */
function addBuilding(p: Province, name: string, tribe: number): Building {
  const b: Building = { ...p.buildings[0], type: typeId(name), index: 0x1f00 + p.buildings.length, tribe, workers: [] }; // число: свободный хэндл
  p.buildings.push(b);
  return b;
}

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
const bldTribes = (p: Province) => p.buildings.map(b => `${BUILDING_TYPES[b.type]}#${b.index}=${b.tribe}`);
const menCount = (p: Province) => p.men.map(l => l.singles.length + l.groups.reduce((n, g) => n + 1 + g.members.length, 0));

describe('пункт 15: здания при смене владельца (FUN_081b0680)', () => {
  it('setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя', () => {
    const s = start(), p = s.save.game.realm.provinces.items[hallIndex(s)];
    for (const n of ['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']) {
      const b = addBuilding(p, n, 0);
      setBuildingTribe(b, 3); // число: любое другое племя
      expect(b.tribe, n).toBe(NEUTRAL_BLD);
    }
    const store = addBuilding(p, 'Store1', 0);
    setBuildingTribe(store, 3); // число: любое другое племя
    expect(store.tribe).toBe(3);
  });

  it('changeOwner закрытой провинции: палатка и дорожный камень — 10, остальные — новому владельцу', () => {
    const s = start(), i = hallIndex(s), p = s.save.game.realm.provinces.items[i];
    const tent = addBuilding(p, 'Tent', 0), road = addBuilding(p, 'RoadStone_E', 0);
    s.screen = { kind: 'realm' } as never;
    changeOwner(s, i, 1, ctxOf(s), () => {}); // число: новый владелец — племя 1
    expect(tent.tribe).toBe(NEUTRAL_BLD);
    expect(road.tribe).toBe(NEUTRAL_BLD);
    expect(p.buildings.filter(b => b !== tent && b !== road).every(b => b.tribe === 1)).toBe(true);
  });

  it('changeOwner с флагом (понижение «до упора»): палатка — 10', () => {
    const s = start(), i = hallIndex(s), p = s.save.game.realm.provinces.items[i];
    const tent = addBuilding(p, 'Tent', 0);
    s.screen = { kind: 'realm' } as never;
    changeOwner(s, i, 1, ctxOf(s), () => {}, true);
    expect(tent.tribe).toBe(NEUTRAL_BLD);
  });

  it('transferTribe (Province_TransferTribe): палатка племени from — 10, чужая — не трогается', () => {
    const s = start(), p = s.save.game.realm.provinces.items[hallIndex(s)];
    const mine = addBuilding(p, 'Tent', 0), other = addBuilding(p, 'Tent', 2); // число: племя 2 — не from
    transferTribe(p, 0, 1);
    expect(mine.tribe).toBe(NEUTRAL_BLD);
    expect(other.tribe).toBe(2);
  });

  // Эталон b39-owner-tent (src/oracle-b/owner-tent.txt): before.tsg b35-tent-own2 (палатка 714 племени 0 в своей 25, 110 человек
  // племени 0) → консоль Realm `owner 0` над 19, `owner 1` над 25 → save01: палатка — 10, остальные 20 построек — 1, люди — 1.
  const OWN = join(RUNS, 'b39-owner-tent/save');
  it.skipIf(!existsSync(join(OWN, 'save01.tsg')))('сценарий против эталона b39-owner-tent: Province_ChangeOwner(25, 1) — постройки и люди как у эталона', async () => {
    const before = new Uint8Array(readFileSync(join(OWN, 'save00.tsg')));
    const after: SaveData = readSave(new Uint8Array(readFileSync(join(OWN, 'save01.tsg'))));
    const app = await loaded(before);
    const st = (): GameState => app.game!.state;
    const p = () => st().save.game.realm.provinces.items[25]; // число: Halls of Freedom
    expect(p().buildings.find(b => b.type === typeId('Tent'))?.tribe).toBe(0); // до: палатка племени 0 (конструктор)
    app.game!.runner.send({ type: 'provinceChangeOwner', province: 19, tribe: 0 }); // число: консоль `owner 0` над 19
    app.game!.runner.send({ type: 'provinceChangeOwner', province: 25, tribe: 1 }); // число: консоль `owner 1` над 25
    app.tick(0);
    const ref = after.game.realm.provinces.items[25];
    expect(p().owner).toBe(ref.owner);
    expect(bldTribes(p())).toEqual(bldTribes(ref)); // 21 постройка: Tent=10, прочие 1 ✅
    expect(menCount(p())).toEqual(menCount(ref)); // 110 человек — у племени 1
    expect(st().save.game.realm.provinces.items[19].owner).toBe(after.game.realm.provinces.items[19].owner);
  }, 120_000);
});

// ------------------------------------------------------------------ пункт 13: снятие с работы

const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const SLAVE = 25; // число: каста раба
const KEY_ENTER = 0x48, KEY_S = 0x1e; // число: eKeyCode Return, s (горячая клавиша Stop панели людей)
const RIGHT = 2; // число: правая кнопка мыши
const BUILD_BTN = { x: 371, y: 13 }, PLACE = { x: 240, y: 470 }, SITE = { x: 291, y: 422 }; // число: как school.txt этапа 37 и carrier.py
const MIB_ADD = 'mib-202'; // число: cVOBldMIB, слот раба: «+» (0xc6 + 2·2)
const PLUS = 8; // число: «+» ×8 — как carrier.py
const MAX_WAIT = 1200; // число: кадров ждать носильщика в окне
const WIN = { x0: 30, y0: 80, x1: 590, y1: 560 }; // число: окно карты без краёв — как carrier.py
const STAND = 48; // число: кадров (4 с) — стоит ли снятый

const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const provOf = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province) => p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]);
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
/** Клетка людей → экран ближнего вида: мир (32x − (y нечётн. ? 16 : 0) + 16, 10y) − камера + окно (0, 0x1e) (view/province/geometry.ts). */
const screenOf = (app: AppSession, m: { x: number; y: number }) => {
  const v = app.shell.prov!.view;
  return { x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x, y: 10 * m.y - v.y + 30 }; // число: MAN_W, MAN_W/2, MAN_H/2, окно 0x1e
};
function drag(app: AppSession, a: { x: number; y: number }, b: { x: number; y: number }) {
  app.input({ kind: 'move', ...a }); app.tick(0);
  app.input({ kind: 'down', ...a, button: 0 }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
  app.input({ kind: 'up', ...b, button: 0 }); app.tick(0);
}
type Work = { cmd: { target: number; res1: number; res2: number; stage: number } | null };
const workOf = (m: object) => (m as { work?: Work }).work;

/** Новая партия → School1 (240, 470) → щелчок по стройке → «+» раба ×8 (как b39-carrier). */
async function siteWithCarriers(): Promise<{ app: AppSession; site: Building }> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
  key(app, KEY_ENTER);
  await app.settled(); app.tick(0);
  click(app, BUILD_BTN);
  const { panelRegions } = await import('../src/view/panels/panel.ts');
  const { BLD_PANEL, BLDSEL_PANEL, BUILD_PANEL } = await import('../src/view/panels/province/index.ts');
  const { restSide } = await import('./lib/side-rest.ts');
  const region = (panel: typeof BLD_PANEL, id: string) => { restSide(app); return panelRegions(panel, app.panelCtx()!).find(r => r.id === id); };
  click(app, center(region(BUILD_PANEL, 'build-19')!.rect)); // Small School
  click(app, center(region(BLDSEL_PANEL, 'bldsel-19')!.rect));
  app.input({ kind: 'move', ...PLACE }); app.tick(0);
  click(app, PLACE); app.game!.runner.stepBy(0);
  const site = provOf(app).buildings.find(b => b.type === typeId('School1'))!;
  click(app, SITE);
  expect(app.shell.prov!.selectedBuilding).toBe(site.index);
  for (let k = 0; k < PLUS; k++) { click(app, center(region(BLD_PANEL, MIB_ADD)!.rect)); app.tick(FRAME); } // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра; два «+» без кадра — один назначенный (✅ pipe12 A)
  app.game!.runner.stepBy(0);
  return { app, site };
}
/** Носильщик стройки в окне карты (раб вне построек с командой), лучше с грузом — как carrier.py. */
function waitCarrier(app: AppSession, site: Building) {
  for (let f = 0; f < MAX_WAIT; f++) {
    const car = allMen(provOf(app)).filter(m => m.caste === SLAVE && m.workBuilding === site.index && !m.building && workOf(m)?.cmd);
    const vis = car.filter(m => { const s = screenOf(app, m); return s.x > WIN.x0 && s.x < WIN.x1 && s.y > WIN.y0 && s.y < WIN.y1; });
    const loaded = vis.filter(m => m.unkB1);
    if (loaded.length) return loaded[0];
    app.tick(FRAME);
  }
  throw new Error('носильщика с грузом в окне нет');
}

describe('пункт 13а: снятие раба с работы сбрасывает команду носильщика (cMan_Slave::vslot61) ✅ b39-carrier', () => {
  it('Stop (s) носильщику с грузом: снят с работы, команда и картинка груза сброшены, стоит', async () => {
    const { app, site } = await siteWithCarriers();
    const c = waitCarrier(app, site);
    const s = screenOf(app, c);
    drag(app, { x: s.x - 24, y: s.y - 34 }, { x: s.x + 24, y: s.y + 12 });
    app.tick(FRAME); // этап 50 (п. 12): выделение — трубой, показ (панель, указатель) — с кадра (Stop — кнопка показанной панели)
    expect(app.shell.prov!.selectedMen).toContain(c.index);
    const sel = [...app.shell.prov!.selectedMen];
    key(app, KEY_S);
    frames(app, 1);
    for (const i of sel) {
      const m = allMen(provOf(app)).find(x => x.index === i)!;
      if (m.caste !== SLAVE) continue;
      expect(m.workBuilding, `${i}`).toBe(0);
      expect(m.unkB1, `${i}: картинка груза`).toBe(0); // ✅ эталон: shape 2 → 0 (до правки — оставалась)
    }
    const at = { x: c.x, y: c.y };
    frames(app, STAND);
    expect(workOf(c)?.cmd ?? null).toBeNull(); // ✅ эталон: цель 0, res1 = res2 = 7, этап 0
    expect({ x: c.x, y: c.y }).toEqual(at); // ✅ эталон: через 4 с там же (до правки — шёл дальше к цели команды)
    expect(c.unkB1).toBe(0);
  }, 600_000);

  it('«идти» (правая кнопка) носильщику: FUN_081c0fb0 — снят с работы (prov vslot 0xfc), груз сброшен, к работе не возвращается', async () => {
    const { app, site } = await siteWithCarriers();
    const c = waitCarrier(app, site);
    const s = screenOf(app, c);
    drag(app, { x: s.x - 24, y: s.y - 34 }, { x: s.x + 24, y: s.y + 12 });
    expect(app.shell.prov!.selectedMen).toContain(c.index);
    click(app, { x: s.x, y: s.y + 40 }, RIGHT); // число: на 40 px ниже — как carrier.py
    frames(app, 1);
    expect(c.workBuilding).toBe(0); // до правки: назначен, после шага — снова к стройке
    expect(c.unkB1).toBe(0);
    expect(site.assignedMen[SLAVE]).toBeLessThan(PLUS);
    frames(app, STAND * 3);
    expect(workOf(c)?.cmd ?? null).toBeNull();
    expect(c.workBuilding).toBe(0);
  }, 600_000);
});

// ------------------------------------------------------------------ пункт 13: «+» касты и кнопка выхода всех

const E37_SAVE00 = join(workDir(), '0-oracle/runs/e37-school/save/save00.tsg');
const PLUS3 = join(workDir(), '39-province-enter/b/b39-plus3.json');
const CARRIER = join(workDir(), '39-province-enter/b/b39-carrier.json');
/** ✅ b39-carrier: новая партия, «+» раба ×8 на стройку School1 — назначены по одному первые свободные по списку одиночек. */
const ORACLE_NEW_PICKS = [794, 834, 835, 837, 838, 839, 840, 841]; // число: номера людей (запись эталона)
/** ✅ b39-plus3: Load save00 e37-school → вход → школа → «+» ×3 — 794, 834, 835 (не 838, 842, 1282: те у e37 лишь сдвинулись —
 *  их потеснили шедшие в школу; у взятых место выхода — клетка до входа, сдвига нет). «−» — первый внутри по списку +0x94 — 834. */
const ORACLE_PLUS3 = [794, 834, 835]; // число: номера людей (запись эталона)
const MIB_SUB = 'mib-203', TKHG = 'bld-tkhg'; // число: «−» (0xc7 + 2·2), кнопка выхода всех
const STUDY_WALK = 180, OUT = 36; // число: кадров — 15 с, 3 с (как паузы plus3.py)

async function schoolFromE37(sound = false): Promise<{ app: AppSession; school: Building; region: (id: string) => { rect: { x: number; y: number; w: number; h: number } } | undefined }> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(E37_SAVE00))]]);
  const { originalSound, recordingMixer } = await import('../src/sound/index.ts');
  const reg = sound ? { ...REGISTRY, sound: { original: () => originalSound({ mixer: recordingMixer() }) } } : REGISTRY;
  const app = await AppSession.open(files, PLAY_MODULES, reg, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, { x: 421, y: 352 }, RIGHT); await app.settled(); app.tick(0); // число: 25 на карте Realm (plus3.py)
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
  const school = provOf(app).buildings.find(x => x.type === typeId('School1'))!;
  click(app, SITE);
  expect(app.shell.prov!.selectedBuilding).toBe(school.index);
  const { panelRegions } = await import('../src/view/panels/panel.ts');
  const { BLD_PANEL } = await import('../src/view/panels/province/index.ts');
  const { restSide } = await import('./lib/side-rest.ts');
  const region = (id: string) => { restSide(app); return panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === id); };
  return { app, school, region };
}

describe('пункт 13г: кого берёт «+» касты (cVOBldMIB::Notify, чётное сообщение) ✅ b39-carrier, b39-plus3', () => {
  it('новая партия, «+» ×8 на стройку — те же 8, что у эталона (первые свободные по списку)', async () => {
    const { app, site } = await siteWithCarriers();
    const got = allMen(provOf(app)).filter(m => m.workBuilding === site.index).map(m => m.index);
    expect(got).toEqual(ORACLE_NEW_PICKS);
    if (existsSync(CARRIER)) expect(got).toEqual(JSON.parse(readFileSync(CARRIER, 'utf8')).picks.at(-1));
  }, 600_000);

  it.skipIf(!existsSync(E37_SAVE00))('Load save00 e37-school → «+» ×3 — 794, 834, 835; «−» выводит 834; tkhg: внутри 0', async () => {
    const { app, school, region } = await schoolFromE37();
    const picks: number[][] = [];
    for (let k = 0; k < ORACLE_PLUS3.length; k++) {
      click(app, center(region(MIB_ADD)!.rect));
      app.tick(FRAME); // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра
      picks.push(allMen(provOf(app)).filter(m => m.workBuilding === school.index).map(m => m.index));
    }
    expect(picks.at(-1)).toEqual(ORACLE_PLUS3);
    if (existsSync(PLUS3)) expect(picks).toEqual(JSON.parse(readFileSync(PLUS3, 'utf8')).picks);
    frames(app, STUDY_WALK);
    expect([...school.workers].sort()).toEqual([...ORACLE_PLUS3].sort()); // ✅ inside15s
    const first = insideOf(school)[0];
    click(app, center(region(MIB_SUB)!.rect));
    frames(app, OUT);
    // «−» — первый в списке людей постройки (+0x94, порядок входа): у эталона вошёл первым 834, у порта — тот, кто дошёл первым
    // (путь и шаг — модуль боя ❓); расхождение — в scenarios-b.md
    expect(school.workers).not.toContain(first);
    expect(insideOf(school).length).toBe(ORACLE_PLUS3.length - 1); // этап 50, п. 16: слоты с дырами — ушедший оставил 0
    click(app, center(region(TKHG)!.rect));
    frames(app, OUT);
    expect(school.workers).toEqual([]);
    expect(app.shell.prov!.selectedMen).toEqual([]); // ✅ selAfterTkhg: пусто
  }, 600_000);
});

describe('пункт 13б: кнопка выхода всех (0xdb) — трубы 8 и 0xf: звук «выбор» дважды на каждого внутри ✅ b39-plus3', () => {
  it('soundActions: leaveBuilding — 2 «select» на живого внутри', async () => {
    const { soundActions } = await import('../src/app/sound.ts');
    const s = start(), i = hallIndex(s), p = s.save.game.realm.provinces.items[i];
    const b = p.buildings[0], men = p.men[0].singles.slice(0, 3); // число: трое внутри
    for (const m of men) { m.building = b.index; b.workers.push(m.index); }
    men[2].cur[0] = 0; // мёртвый внутри — только труба 0xf
    const ui = soundActions([{ type: 'command', command: { type: 'leaveBuilding', tribe: 0, province: i, building: b.index } }], s);
    expect(ui).toEqual(new Array(5).fill({ kind: 'select' })); // число: 2 + 2 + 1
    expect(soundActions([{ type: 'command', command: { type: 'leaveBuilding', tribe: 0, province: i, building: b.index } }])).toEqual([]);
  });

  it.skipIf(!existsSync(E37_SAVE00))('вводом: «+» ×3, «−», tkhg — в кадре tkhg 4 play button1 на сервере игры (двое внутри), как у эталона', async () => {
    const { app, region } = await schoolFromE37(true);
    for (let k = 0; k < ORACLE_PLUS3.length; k++) { click(app, center(region(MIB_ADD)!.rect)); app.tick(FRAME); } // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра; два «+» без кадра — один назначенный (✅ pipe12 A)
    frames(app, STUDY_WALK);
    click(app, center(region(MIB_SUB)!.rect));
    frames(app, OUT);
    const n0 = app.sound!.log.length;
    click(app, center(region(TKHG)!.rect));
    frames(app, 2);
    const plays = app.sound!.log.slice(n0).filter(l => l.ev === 'play' && /events\/button1\.wav$/.test(l.file));
    const game = plays.filter(l => l.srv === 1); // число: сервер 1 — события таблицы (у эталона srv=1)
    expect(game.length).toBe(4); // ✅ sound.log b39-plus3: pf 753 — 4 × button1 на srv 1 (до правки — 0)
    // каналы у эталона 3, 4, 3, 4 (тот же AO перезапускается, was = прошлый канал); у порта номера другие — заняты иными
    // звуками кадра (люди, окружение), чередование то же
    expect(game[1].ch).not.toBe(game[0].ch);
    expect(game[2].ch).toBe(game[0].ch);
    expect(game[3].ch).toBe(game[1].ch);
  }, 600_000);
});

// ------------------------------------------------------------------ состояния каталога и лаборатория

describe('состояния этапа 39 (Б) — каталог и лаборатория', () => {
  const src: StateSource = {
    files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
  };
  const cat = buildCatalog(readOracleDescs());
  const load = (id: string) => cat.find(e => e.id === `built/${id}`)!.load(src);
  it('в каталоге', () => { for (const b of FB39B_STATES) expect(BUILT_STATES).toContain(b); expect(FB39B_STATES.length).toBeGreaterThanOrEqual(4); });
  it('fb39b-owner-tent / -road: 25 у племени 1, палатка и дорожный камень — 10, прочие — 1', async () => {
    for (const id of ['fb39b-owner-tent', 'fb39b-owner-road']) {
      const p = (await load(id)).save.game.realm.provinces.items[HOME];
      expect(p.owner).toBe(1);
      for (const b of p.buildings) expect(b.tribe, `${id} ${BUILDING_TYPES[b.type]}`).toBe(/^(Tent|RoadStone)/.test(BUILDING_TYPES[b.type]) ? NEUTRAL_BLD : 1);
    }
  }, 120_000);
  it('fb39b-site-8: назначены те же 8, что у эталона b39-carrier', async () => {
    const p = (await load('fb39b-site-8')).save.game.realm.provinces.items[HOME];
    const site = p.buildings.find(b => b.type === typeId('School1'))!;
    expect(allMen(p).filter(m => m.workBuilding === site.index).map(m => m.index)).toEqual(ORACLE_NEW_PICKS);
  }, 120_000);
  it('fb39b-farm-inside: на ферме трое рабов внутри и назначены', async () => {
    const p = (await load('fb39b-farm-inside')).save.game.realm.provinces.items[HOME];
    const farm = p.buildings.find(b => b.workers.length === FB39B_INSIDE)!;
    expect(farm).toBeDefined();
    expect(farm.assignedMen[SLAVE]).toBe(FB39B_INSIDE);
    for (const i of farm.workers) expect(allMen(p).find(m => m.index === i)).toMatchObject({ building: farm.index, workBuilding: farm.index });
  }, 120_000);
  it.each(FB39B_STATES.map(b => b.id))('%s открывается в лаборатории (view=play), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 300_000);
});

// ------------------------------------------------------------------ пункт 14: «зажат ли» (FUN_08153360)

describe('пункт 14: «зажат ли» — запрос к точке у зажатого людьми и следом постройки (мутации N8/N9 этапа 37)', () => {
  /** Человек в (30, 30); соседи, попавшие в одну клетку карты C, — след постройки (байт 0x40|2, постройка 1×1 в C — первая
   *  в списке провинции, готовая), остальные соседи — заняты рабами. */
  async function boxedField() {
    const { field, put, setCell, BLD } = await import('./lib/move.ts');
    const { buildGrid, refreshOccupancy, step, manToMapCell } = await import('../src/combat/index.ts');
    const f = field(30, 30);
    const at = { x: 30, y: 30 }, own = manToMapCell(at.x, at.y);
    const nb = Array.from({ length: 8 }, (_, d) => step(at.x, at.y, d)); // число: 8 соседей
    const key = (c: { x: number; y: number }) => `${c.x},${c.y}`;
    const count = new Map<string, number>();
    for (const n of nb) { const c = manToMapCell(n.x, n.y); if (key(c) !== key(own)) count.set(key(c), (count.get(key(c)) ?? 0) + 1); }
    const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const [cx, cy] = best.split(',').map(Number);
    setCell(f, cx, cy, BLD);
    const p = f.s.save.game.realm.provinces.items[f.province];
    const b = { ...(p.buildings[0] ?? {}), index: 0x1f00, type: typeId('Store1'), x: cx, y: cy, w: 1, h: 1, tribe: 0, underConstruction: 0, unkB9: 0, workers: [], menInside: 0 } as Building; // число: свободный хэндл
    p.buildings.unshift(b);
    const m = put(f, 'Slave', at.x, at.y);
    const inFp = nb.filter(n => key(manToMapCell(n.x, n.y)) === best);
    for (const n of nb) if (key(manToMapCell(n.x, n.y)) !== best) put(f, 'Slave', n.x, n.y);
    const g = buildGrid(f.t); refreshOccupancy(g, p);
    return { f, p, g, m, b, inFp };
  }

  it('к точке: соседи — люди и след готовой постройки → сразу отказ (RS.fail): след — преграда (DAT_084c9320[тип | 0x40] = 0)', async () => {
    const { postRequest, RS, liveOf } = await import('../src/combat/index.ts');
    const { p, g, m, inFp } = await boxedField();
    expect(inFp.length).toBeGreaterThan(0); // часть соседей — в следе (иначе тест — про людей, как этапа 8)
    expect(inFp.length).toBeLessThan(8); // число: и часть — люди
    postRequest(g, p, m, { x: 60, y: 60 }); // число: точка вдали
    expect(liveOf(m).mv.rsState).toBe(RS.fail); // N8/N9 (след не преграда и для точки) — RS.greedy
  });

  it('к самой этой постройке — тоже отказ: у FUN_08153360 исключения для цели нет ✅ b39-boxed (правка этапа 37 снята)', async () => {
    const { postRequest, RS, liveOf } = await import('../src/combat/index.ts');
    const { p, g, m, b } = await boxedField();
    postRequest(g, p, m, { building: b });
    expect(liveOf(m).mv.rsState).toBe(RS.fail);
  });

  const BOXED = join(workDir(), '39-province-enter/b/b39-boxed.json');
  it.skipIf(!existsSync(E37_SAVE00))('сценарий против эталона b39-boxed: Load save00 e37-school → «+» ×1 — 794 зажат, назначен, 30 с стоит', async () => {
    const { app, school, region } = await schoolFromE37();
    const m = allMen(provOf(app)).find(x => x.index === 794)!;
    const at = { x: m.x, y: m.y };
    if (existsSync(BOXED)) { // ✅ матрица эталона: 3 соседа — след (байт 0x42, DAT_084c9320 = 0), 5 — люди
      const o = JSON.parse(readFileSync(BOXED, 'utf8'));
      expect(o.nbr['794'].boxed).toBe(true);
      expect(o.nbr['794'].at.slice(0, 2)).toEqual([at.x, at.y]);
      expect(o.passTable).toEqual({ 1: 1, 2: 1, 3: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1 }); // число: DAT_084c9320 из памяти = PASS_TYPES порта
    }
    click(app, center(region(MIB_ADD)!.rect));
    frames(app, 360); // число: кадров — 30 с, как track794 эталона
    expect([m.building, m.workBuilding, m.x, m.y]).toEqual([0, school.index, at.x, at.y]);
    const { liveOf, RS } = await import('../src/combat/index.ts');
    expect(liveOf(m).mv.rsState).toBe(RS.fail); // ✅ +0x14c = 4
  }, 600_000);
});

// ------------------------------------------------------------------ сплошной проход мутациями (заход 3): границы и ветки

describe('п. 13а: unassignWork — cProvince::vslot61 только при месте работы; cMan_Slave::vslot61 — только у раба', () => {
  const ctxWith = (b: Building | null) => ({ building: (i: number) => (b && b.index === i ? b : null) }) as never;
  const bld = (caste: number, n: number) => ({ index: 7, assignedMen: Object.assign(new Array(42).fill(0), { [caste]: n }) }) as unknown as Building; // число: хэндл, каст
  const man = (caste: number, work: number, shape: number) => ({ caste, workBuilding: work, unkB1: shape }) as never as import('../src/core/index.ts').Man;
  it('раб без места работы: ничего (картинка груза остаётся)', async () => {
    const { unassignWork } = await import('../src/combat/index.ts');
    const m = man(SLAVE, 0, 3); // число: картинка 3 (кукуруза)
    unassignWork(ctxWith(null), m);
    expect([m.workBuilding, m.unkB1]).toEqual([0, 3]); // число: без проверки «есть место» картинка стала бы 0 (W19)
  });
  it('раб с местом работы: снят, назначенных −1, картинка 0', async () => {
    const { unassignWork } = await import('../src/combat/index.ts');
    const b = bld(SLAVE, 2), m = man(SLAVE, 7, 2); // число: двое назначено, картинка 2
    unassignWork(ctxWith(b), m);
    expect([m.workBuilding, m.unkB1, b.assignedMen[SLAVE]]).toEqual([0, 0, 1]); // число: 2 − 1
  });
  it('назначенных 0 — не уходит в минус; не раб — картинка не трогается', async () => {
    const { unassignWork } = await import('../src/combat/index.ts');
    const WOODC = 19; // число: каста лесоруба (cWorker)
    const b = bld(WOODC, 0), m = man(WOODC, 7, 1); // число: картинка 1
    unassignWork(ctxWith(b), m);
    expect([m.workBuilding, m.unkB1, b.assignedMen[WOODC]]).toEqual([0, 1, 0]);
  });
});

describe('п. 13а: снос стройки (Building_Demolish → снять с работы, экономика) — носильщик с грузом бросает груз', () => {
  it('носильщик с грузом, стройку снесли — место работы 0, команда сброшена, картинка 0 (снимает экономика, не бой)', async () => {
    const { app, site } = await siteWithCarriers();
    const c = waitCarrier(app, site);
    expect(c.unkB1).not.toBe(0);
    app.game!.runner.send({ type: 'demolish', tribe: 0, province: HOME, building: site.index });
    frames(app, STAND);
    expect([c.workBuilding, c.unkB1, workOf(c)?.cmd ?? null]).toEqual([0, 0, null]); // без сброса в экономике картинка оставалась бы
  }, 600_000);
});

describe('п. 13а: экономика не трогает раба без работы и без команды', () => {
  it('свободный раб с картинкой груза ≠ 0 (правка полей) — через 48 кадров картинка та же', async () => {
    const { app } = await siteWithCarriers();
    const free = allMen(provOf(app)).find(m => m.caste === SLAVE && !m.workBuilding && !m.building && m.x !== 0xffff)!; // число: на карте
    free.unkB1 = 3; // число: кукуруза
    frames(app, STAND);
    expect(free.unkB1).toBe(3); // без «и есть команда» экономика сбрасывала бы его каждый кадр
  }, 600_000);
});

describe('п. 14: boxedIn — свободен хоть один из 8 соседей → не зажат', () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7])('свободен только сосед %i — запрос к точке ставится (RS.greedy)', async d => {
    const { field, put } = await import('./lib/move.ts');
    const { buildGrid, refreshOccupancy, step, postRequest, RS, liveOf } = await import('../src/combat/index.ts');
    const f = field(30, 30);
    const m = put(f, 'Slave', 30, 30);
    for (let k = 0; k < 8; k++) if (k !== d) { const n = step(30, 30, k); put(f, 'Slave', n.x, n.y); } // число: 8 направлений
    const p = f.s.save.game.realm.provinces.items[f.province];
    const g = buildGrid(f.t); refreshOccupancy(g, p);
    postRequest(g, p, m, { x: 60, y: 60 }); // число: точка вдали
    expect(liveOf(m).mv.rsState).toBe(RS.greedy);
  });
});

describe('п. 13б: звук tkhg — границы «жив»', () => {
  it('hp 0, умирает (doing 2), призрак (doing 10) — по одному звуку; нет постройки — ни одного', async () => {
    const { soundActions } = await import('../src/app/sound.ts');
    const s = start(), i = hallIndex(s), p = s.save.game.realm.provinces.items[i];
    const b = p.buildings[0], men = p.men[0].singles.slice(0, 4); // число: четверо внутри
    for (const m of men) { m.building = b.index; b.workers.push(m.index); }
    men[0].cur[0] = 1; // число: hp 1 — жив
    men[1].cur[0] = 0; // число: hp 0 — мёртв
    men[2].doing = 2; // число: умирает
    men[3].doing = 10; // число: призрак
    const cmd = (building: number) => ({ type: 'command', command: { type: 'leaveBuilding', tribe: 0, province: i, building } }) as never;
    expect(soundActions([cmd(b.index)], s).length).toBe(2 + 1 + 1 + 1); // число: живой 2, остальные по 1
    expect(soundActions([cmd(0x1fff)], s)).toEqual([]); // число: хэндла нет
  });
});
