// Этап 48, замечание 25 (груз отряда лам при входе в провинцию): сценарии против записей эталона (stages/48-feedback-10/src/
// oracle25.py; выжимки — tests/data/feedback-48-<id>.json, пишет stages/48-feedback-10/src/digest25.py). Сохранение начала
// записи — work/48-feedback-10/<id>/00-realm.tsg (вне git, sha256 в выжимке); нет файла — сверка пропускается (check:full).
//   Realm: от сохранения тот же приказ «Go There And Enter» отряду 0 в его город 25 и те же сутки (все модули симуляции
//          настоящие) → по суткам: ГСЧ, склад отряда, груз/картинка/здание лам, стройка и склады, запасы провинции.
//   Провинция (store): Load на странице игры → сутки до входа → вход → рамка + правый щелчок по складу 468 (manSelect,
//          manToBuilding) → кадры: кто вошёл в склад, груз лам, запас склада — покадрово.
//   Без приказов (idle, 4.0 — «рабы ходят к ламам?»): Load → вход → lastFrame кадров: груз лам, стройка, resTotal не меняются;
//          рабы стройки не идут к ламам — их места по пробам совпадают.
//   Приказы (orders): Load → вход → рамка + правый щелчок по стройке 629, затем по Hut 464 → кадры: здание, груз, картинка лам и
//          погонщика, stock/need стройки — покадрово (лама в стройке сдаёт дерево; стройка выставляет её — выход в первом кадре
//          приказа «выйти», Man_ProcessUserCommand case 5 — этап 48).
//   Лагерь (nostore, звено «г»): люди палатки уходят отрядом (provinceLeave) → склад нового отряда.
// Разбор — stages/48-feedback-10/out/research-25.md, сценарии — out/scenarios.md.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, type GameState, type Man, type Province } from '../src/core/index.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workFileStatus } from '../src/lab/node/work-plugin.ts';
import { recount } from '../src/economy/stock.ts';
import { F, provinceLeave, storeGet, unitTribe } from '../src/realm/index.ts';
import { runOracleDays } from './lib/realm-oracle.ts';
import { ctxOf, selap } from './lib/realm.ts';
import { click, OWN_PROVINCE_AT } from './lib/port-saves.ts';

type Bld = { stock: number[]; need: number[]; ticks: number; cres: number; uc: number; dem: number };
type Day = { d: number; rng: number[]; res: number[]; men: Record<string, number[]>; blds: Record<string, Bld>; units: number[][] };
type Digest = {
  id: string; home: number;
  realm: { save: { file: string; sha256: string }; cmds: object[]; from: number; to: number; days: Day[] };
  prov: { day: number; lastFrame: number; order: number | null; missing: number[]; frames: [number, Record<string, number[]>, number[]][];
    campStore: number[] | null; campCap: number | null; lastMen: Record<string, number[]> };
};
const DATA = join(import.meta.dirname, 'data');
const DIGESTS: Digest[] = readdirSync(DATA).filter(f => /^feedback-48-(store|nostore)\.json$/.test(f)).map(f => JSON.parse(readFileSync(join(DATA, f), 'utf8')) as Digest);
type Idle = { id: string; home: number; hut: number; save: { file: string; sha256: string }; lastFrame: number; missing: number[];
  changes: [number, Record<string, number[]>, number[], number[], number, number[]][]; slaves: [number, Record<string, number[]>][] };
const IDLE = JSON.parse(readFileSync(join(DATA, 'feedback-48-idle.json'), 'utf8')) as Idle;
type Orders = { id: string; home: number; hut: number; save: { file: string; sha256: string }; lastFrame: number; missing: number[];
  orders: { frame: number; target: number }[]; frames: [number, Record<string, number[]>, number[], number[]][] };
const ORDERS = JSON.parse(readFileSync(join(DATA, 'feedback-48-orders.json'), 'utf8')) as Orders;
type StoreCamp = { id: string; home: number; save: { file: string; sha256: string }; menBefore: Record<string, number[]>; campStore: number[]; campCap: number };
const STORECAMP = JSON.parse(readFileSync(join(DATA, 'feedback-48-storecamp.json'), 'utf8')) as StoreCamp;
const STORECAMP_STORES = [466, 467, 468, 470]; // число: склады провинции 25 (oracle25.py STORES)
const NOWHERE = 0xffff; // число: x, y человека внутри постройки (эталон пишет −1 — s16)
const SPEC = PLAY_MODULES.replace(',sound=original', ''); // все модули симуляции настоящие (ИИ и миссии тратят ГСЧ суток, как у эталона)
const KEEP = new Set([28, 30]); // число: касты лама, погонщик — как снимок эталона (oracle25.snap)
const STORE = 468; // число: Small Store провинции 25 — цель приказа (oracle25.py STORE)
const FRAME = 83_334; // число: кадр провинции, мкс
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause
const US_PER_MS = 1000; // число: мкс в мс
const RES = 7; // число: ресурсов (resTotal, склад отряда)

const bytesOf = (f: { file: string; sha256: string }): Uint8Array => new Uint8Array(readFileSync(workFileStatus(f).path));
const has = (f: { file: string; sha256: string }): boolean => workFileStatus(f).status === 'ok';

function eachMan(p: Province, f: (m: Man, leader: number) => void): void {
  for (const l of p.men) {
    if (!l) continue;
    for (const m of l.singles) f(m, 0);
    for (const g of l.groups) { f(g.leader, 0); for (const m of g.members) f(m, g.leader.index); }
  }
}

/** Снимок суток — как digest25.py (Realm). */
function day(s: GameState, home: number, watch: Set<string>): Day {
  const g = s.save.game, p = g.realm.provinces.items[home]!;
  const men: Record<string, number[]> = {};
  eachMan(p, (m, leader) => { if (KEEP.has(m.caste)) men[m.index] = [...m.cargo, m.unkB1, m.building, leader]; });
  const blds: Record<string, Bld> = {};
  for (const b of p.buildings) if (watch.has(String(b.index)))
    blds[b.index] = { stock: b.stock.slice(), need: b.needLeft.slice(), ticks: b.constructTicksLeft, cres: b.constructResource, uc: b.underConstruction, dem: b.unkB9 };
  const units = g.realm.realmUnits.items.filter(u => unitTribe(u) === 0).map(u => Array.from({ length: RES }, (_, r) => storeGet(u, r)));
  return { d: g.realm.day, rng: [s.rng.main.count, s.rng.main.x], res: recount(g, p, selap()).total.slice(0, RES), men, blds, units };
}

/** Снимок кадра — как digest25.py (провинция): здание, груз, картинка лам и погонщика; запас склада. */
function frame(p: Province): [Record<string, number[]>, number[]] {
  const men: Record<string, number[]> = {};
  eachMan(p, m => { if (KEEP.has(m.caste)) men[m.index] = [m.building, ...m.cargo, m.unkB1]; });
  return [men, p.buildings.find(b => b.index === STORE)!.stock.slice()];
}

/** Realm записи: сутки порта по одним. */
function realmRun(dg: Digest, until = dg.realm.to): { s: GameState; days: Day[] } {
  const s = loadGame(bytesOf(dg.realm.save));
  const watch = new Set(dg.realm.days.flatMap(d => Object.keys(d.blds)));
  const days: Day[] = []; // сутки сохранения не сверяем: resTotal в .tsg не пересчитан (эталон пишет 0 до первых суток)
  runOracleDays(s, until, dg.realm.cmds as never, SPEC, () => { days.push(day(s, dg.home, watch)); });
  return { s, days };
}

describe('замечание 25: груз отряда лам при входе в провинцию — против эталона (этап 48)', () => {
  it('выжимки записей есть (store, nostore)', () => {
    expect(DIGESTS.map(d => d.id).sort()).toEqual(['nostore', 'store']);
  });

  for (const dg of DIGESTS) {
    it.skipIf(!has(dg.realm.save))(`${dg.id}: вход отряда — груз склада отряда на ламах вперемешку, стройка и еда с лам; ${dg.realm.to - dg.realm.from} суток, по суткам ✅`, () => {
      const { days } = realmRun(dg);
      const want = new Map(dg.realm.days.map(d => [d.d, d]));
      let n = 0;
      for (const got of days) {
        const o = want.get(got.d);
        if (!o) continue;
        expect(got).toEqual(o);
        n++;
      }
      expect(n).toBe(dg.realm.days.filter(d => d.d > dg.realm.from && d.d <= dg.realm.to).length);
      // смысл записи: после входа груз на ламах, склад отряда исчез с отрядом, ничего не пропало
      const first = dg.realm.days[1]!;
      const onLamas = Object.values(first.men).reduce((a, v) => a + v.slice(0, RES).reduce((x, y) => x + y, 0), 0);
      expect(onLamas).toBeGreaterThan(0);
    });
  }

  const store = DIGESTS.find(d => d.id === 'store');
  it.skipIf(!store || !has(store.realm.save))('store: ламы, вошедшие в склад по приказу, сдают груз на следующем кадре; погонщика склад не пускает — ламы выходят к нему ✅ покадрово', async () => {
    const dg = store!;
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), bytesOf(dg.realm.save)]]);
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
    const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
    click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    for (const c of dg.realm.cmds) app.game!.runner.send(c as never);
    app.tick(0);
    const g = () => app.game!.state.save.game.realm;
    click(app, PAUSE);
    while (g().day < dg.prov.day) app.tick(g().msPerDay * US_PER_MS);
    click(app, PAUSE);
    expect(g().day).toBe(dg.prov.day);
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
    const P = () => app.game!.state.save.game.realm.provinces.items[dg.home]!;
    const got: [number, Record<string, number[]>, number[]][] = [];
    let prev = '';
    const skip = new Set(dg.prov.missing);
    for (let f = 1; f <= dg.prov.lastFrame; f++) { // число: кадр 1 — первый кадр провинции
      if (f === dg.prov.order) {
        const men = P().men[0]!.groups.filter(x => x.leader.caste === 30).flatMap(x => [x.leader, ...x.members]).filter(m => !m.building).map(m => m.index); // число: погонщик
        app.game!.runner.send({ type: 'manSelect', tribe: 0, province: dg.home, men } as never);
        app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: dg.home, men, building: STORE, flag: true } as never);
      }
      if (!skip.has(f)) { // кадр, пропущенный записью эталона, не смотрим — изменение видно в следующем записанном
        const v = frame(P()), k = JSON.stringify(v);
        if (k !== prev) got.push([f, ...v]);
        prev = k;
      }
      app.tick(FRAME);
    }
    expect(got).toEqual(dg.prov.frames);
  }, 120_000);

  const nostore = DIGESTS.find(d => d.id === 'nostore');
  it.skipIf(!nostore || !has(nostore.realm.save) || !nostore.prov.campStore)('nostore: выход лагерем — в складе нового отряда груз, который влез по порядку членов (остальное пропадает) ✅', () => {
    const dg = nostore!;
    const { s } = realmRun(dg, dg.prov.day);
    const p = s.save.game.realm.provinces.items[dg.home]!;
    const men: Record<string, number[]> = {};
    eachMan(p, (m, leader) => { if (KEEP.has(m.caste)) men[m.index] = [...m.cargo, m.unkB1, 0, leader]; }); // число: здание — на карте (кадр эталона)
    const want = Object.fromEntries(Object.entries(dg.prov.lastMen).map(([i, v]) => [i, [...v.slice(0, RES + 1), 0, v[RES + 2]]]));
    expect(men).toEqual(want); // в открытой провинции груз не тратится — тот же, что в кадре эталона перед лагерем
    provinceLeave(s, dg.home, ctxOf(s));
    const u = s.save.game.realm.realmUnits.items.filter(x => unitTribe(x) === 0).at(-1)!;
    expect(Array.from({ length: RES }, (_, r) => storeGet(u, r))).toEqual(dg.prov.campStore);
    expect(u.fields[F.capacity]).toBe(dg.prov.campCap);
  });

  it.skipIf(!has(IDLE.save))(`idle: открытая провинция без складов, стройка 629 с рабами, гружёные ламы, ${IDLE.lastFrame} кадров без приказов — рабы к ламам не ходят, груз и стройка стоят ✅ покадрово`, async () => {
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), bytesOf(IDLE.save)]]);
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
    const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
    click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
    const st = app.game!.state, P = () => st.save.game.realm.provinces.items[IDLE.home]!;
    const pos = (v: number) => (v === NOWHERE ? -1 : v);
    const skip = new Set(IDLE.missing), probes = new Map(IDLE.slaves.map(([f, v]) => [f, v]));
    const changes: Idle['changes'] = [], slaves: Idle['slaves'] = [];
    let prev = '';
    for (let f = 1; f <= IDLE.lastFrame; f++) { // число: кадр 1 — первый кадр провинции
      if (!skip.has(f)) {
        const p = P(), h = p.buildings.find(b => b.index === IDLE.hut)!;
        const lam: Record<string, number[]> = {}, sl: Record<string, number[]> = {};
        eachMan(p, m => {
          if (KEEP.has(m.caste)) lam[m.index] = [m.building, pos(m.x), pos(m.y), ...m.cargo];
          if (m.caste === 25 && m.workBuilding === IDLE.hut) sl[m.index] = [m.building, pos(m.x), pos(m.y), ...m.cargo]; // число: раб
        });
        const v: [Record<string, number[]>, number[], number[], number, number[]] = [lam, h.stock.slice(), h.needLeft.slice(), h.constructTicksLeft, recount(st.save.game, p, selap()).total.slice(0, RES)];
        const k = JSON.stringify(v);
        if (k !== prev) changes.push([f, ...v]);
        prev = k;
        if (probes.has(f)) slaves.push([f, sl]);
      }
      app.tick(FRAME);
    }
    expect(changes).toEqual(IDLE.changes);
    expect(changes.length).toBe(1); // ничего не менялось с первого кадра
    expect(slaves).toEqual(IDLE.slaves);
  }, 300_000);

  it.skipIf(!has(ORDERS.save))(`orders: отряд в стройку 629, затем в Hut 464 — ламы сдают недостающее дерево стройке, стройка выставляет их и они заходят снова; ${ORDERS.lastFrame} кадров ✅ покадрово`, async () => {
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), bytesOf(ORDERS.save)]]);
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
    const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
    click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
    const P = () => app.game!.state.save.game.realm.provinces.items[ORDERS.home]!;
    const skip = new Set(ORDERS.missing);
    const got: Orders['frames'] = [];
    let prev = '';
    for (let f = 1; f <= ORDERS.lastFrame; f++) { // число: кадр 1 — первый кадр провинции
      for (const o of ORDERS.orders) if (o.frame === f) {
        const men = P().men[0]!.groups.filter(x => x.leader.caste === 30).flatMap(x => [x.leader, ...x.members]).filter(m => !m.building).map(m => m.index); // число: погонщик
        app.game!.runner.send({ type: 'manSelect', tribe: 0, province: ORDERS.home, men } as never);
        app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: ORDERS.home, men, building: o.target, flag: true } as never);
      }
      if (!skip.has(f)) {
        const p = P(), h = p.buildings.find(b => b.index === ORDERS.hut)!;
        const men: Record<string, number[]> = {};
        eachMan(p, m => { if (KEEP.has(m.caste)) men[m.index] = [m.building, ...m.cargo, m.unkB1]; });
        const v: [Record<string, number[]>, number[], number[]] = [men, h.stock.slice(), h.needLeft.slice()];
        const k = JSON.stringify(v);
        if (k !== prev) got.push([f, ...v]);
        prev = k;
      }
      app.tick(FRAME);
    }
    expect(got).toEqual(ORDERS.frames);
  }, 300_000);

  it.skipIf(!has(STORECAMP.save))('storecamp: выход лагерем при складах — в складе нового отряда груз первой ламы, склады остального не получают ✅', () => {
    const s = loadGame(bytesOf(STORECAMP.save));
    const p = s.save.game.realm.provinces.items[STORECAMP.home]!;
    const men: Record<string, number[]> = {};
    eachMan(p, m => { if (KEEP.has(m.caste)) men[m.index] = m.cargo.slice(); });
    expect(men).toEqual(STORECAMP.menBefore);
    const stores = (q: Province) => Object.fromEntries(q.buildings.filter(b => STORECAMP_STORES.includes(b.index)).map(b => [b.index, b.stock.slice()]));
    const stock0 = stores(p);
    provinceLeave(s, STORECAMP.home, ctxOf(s));
    const u = s.save.game.realm.realmUnits.items.filter(x => unitTribe(x) === 0).at(-1)!;
    expect(Array.from({ length: RES }, (_, r) => storeGet(u, r))).toEqual(STORECAMP.campStore);
    expect(u.fields[F.capacity]).toBe(STORECAMP.campCap);
    expect(Object.keys(stock0).length).toBe(STORECAMP_STORES.length);
    expect(stores(s.save.game.realm.provinces.items[STORECAMP.home]!)).toEqual(stock0);
  });
});
