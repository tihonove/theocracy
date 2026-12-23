// Этап 10, кусок К1: маршрут, движение по дорогам, город, поход, еда в пути, караван.
// Источники: stages/4-balance/out/balance/caravans.md (§2 маршрут, §3 скорость, еда в пути), trade.md (груз, еда в дорогу);
// функции оригинала — комментарии src/realm/*.ts (Realm_RouteDays 0x81f9d30, Road_MoveUnits 0x8129870, Town_UnitArrives
// 0x8128b00, RealmUnit_FeedDays 0x812bcb0, RealmUnit_FeedMan 0x812b410, cUCMDTrade 0x812a8f0, UCMDTrade_LoadFood 0x812c7c0).
import { describe, expect, it } from 'vitest';
import { saveGame, loadGame, realmMapDraw, realmMapReset, type Command, type GameState } from '../src/core/index.ts';
import {
  caravanDays, CMD, F, feedDays, loadFood, march, newCmd, newUnit, rationCorn, rationMeat, realmCtx, routeDays, ROUTE, storeGet,
  storeSet, storeFree, storePut, storeTake, T, unitCross, unload, countIn, C, crossInDir, roadBetween,
} from '../src/realm/index.ts';
import { catalogState } from './lib/realm-data.ts';
import { ctxOf, man, runDays, selap, start } from './lib/realm.ts';

const HOME = 25, NB = 31; // провинция игрока и сосед (дорога 43, 42 точки)
const ownNeighbour = (s: GameState) => { s.save.game.realm.provinces.items[NB].owner = 0; return s; };

describe('маршрут — Realm_RouteDays (caravans.md §2)', () => {
  it('сутки = Σ точек дорог; первый шаг — сосед; цель режима 1 проходима, нейтралы и чужие — нет', () => {
    const s = catalogState('s4-console'), g = s.save.game;
    expect(routeDays(g.realm, g.tribes, 0, 3, 5, ROUTE.enter)).toEqual({ next: 3, days: 80 }); // дорога 0: 80 точек
    // игрок из 25: соседи чужие (1) и нейтральные (7) — пути нет; режим 1 — только в саму цель-соседа
    expect(routeDays(g.realm, g.tribes, 25, 0, 0, ROUTE.normal)).toEqual({ next: -1, days: 0 });
    expect(routeDays(g.realm, g.tribes, 25, 31, 0, ROUTE.enter)).toEqual({ next: 31, days: 42 });
    expect(routeDays(g.realm, g.tribes, 25, 31, 0, ROUTE.normal).next).toBe(-1);
    expect(routeDays(g.realm, g.tribes, 25, 19, 0, ROUTE.enter).next).toBe(19); // нейтральная цель в режиме 1 — да
    // режим 2 (ИИ) — всё проходимо; цель не задана — −1
    expect(routeDays(g.realm, g.tribes, 25, 22, 0, ROUTE.any)).toEqual({ next: 19, days: 39 + 37 }); // 25 → 19 → 22 короче, чем через 31 (42 + 47)
    expect(routeDays(g.realm, g.tribes, 25, -1, 0, ROUTE.any)).toEqual({ next: -1, days: -1 });
    expect(routeDays(g.realm, g.tribes, 25, 25, 0, ROUTE.any)).toEqual({ next: 25, days: 0 });
  });
  it('союзник проходим, свой — тоже (cTribe::IsSelfOrAllied)', () => {
    const s = start(), g = s.save.game;
    g.tribes[1].relation[0] = 5; g.tribes[0].relation[1] = 5;
    expect(routeDays(g.realm, g.tribes, 25, 22, 0, ROUTE.normal)).toEqual({ next: 31, days: 89 });
  });
  it('город по направлению (FUN_08128960) и дорога между соседями', () => {
    const g = start().save.game;
    expect(crossInDir(g.realm, 25, 0)).toBe(19); // дорога 32 [19, 3, 25, 0, 23]: у города 25 — направление 0 (N)
    expect(crossInDir(g.realm, 25, 3)).toBe(32); // дорога 42 [25, 3, 32, 2, 25]: у 25 — 3 (E)
    expect(crossInDir(g.realm, 25, 1)).toBe(31);
    expect(crossInDir(g.realm, 25, 9)).toBe(-1);
    expect(roadBetween(g.realm, 25, 31)).toBe(43);
    expect(roadBetween(g.realm, 25, 0)).toBe(-1);
  });
});

describe('движение — Road_MoveUnits, Town_UnitArrives (caravans.md §3)', () => {
  it('отряд ИИ s4-console: 1 точка в сутки, на 77-е сутки в городе 3, на 78-е — вход (cUCMDEnter) и исчезает', () => {
    const s = catalogState('s4-console'), r = s.save.game.realm;
    expect(r.roads.items[0].units.items[0]).toEqual({ unit: 0, point: [2, 1] });
    runDays(s, 1);
    expect(r.roads.items[0].units.items[0].point[0]).toBe(3);
    expect(r.realmUnits.items[0].fields[F.roadLeft]).toBe(77); // +0x49 = точек − позиция
    runDays(s, 75);
    expect(unitCross(r.realmUnits.items[0])).toBe(-1);
    runDays(s, 1);
    const u = r.realmUnits.items[0];
    expect(unitCross(u)).toBe(3);
    expect([u.fields[F.x], u.fields[F.y]]).toEqual(r.crosses.items[3].fields); // точка = город
    expect(u.fields[F.heading]).toBe(r.roads.items[0].fields[3]); // направление у конца B
    expect(r.crosses.items[3].units.ids).toEqual([0]);
    const ev = runDays(s, 1);
    expect(r.realmUnits.items).toHaveLength(0); // армия 1 в свою провинцию — декорация (UCMDEnter_Enter: армия > 1)
    expect(r.crosses.items[3].units.ids).toEqual([]);
    expect(ev.some(e => e.type === 'unitGone')).toBe(true);
  });

  it('поход: отряд из людей провинции, стоянка в городе, путь к своей провинции = 42 точки → 42 суток + 1 на выход', () => {
    const s = ownNeighbour(start()), r = s.save.game.realm;
    const count = () => { const l = r.provinces.items[HOME].men[0]; return l.singles.length + l.groups.reduce((a, g) => a + 1 + g.members.length, 0); };
    const before = count();
    runDays(s, 1, [{ type: 'march', tribe: 0, from: HOME, to: NB, count: 3 }]);
    const u = r.realmUnits.items[0];
    const inUnit = u.men.singles.length + u.men.groups.reduce((a, g) => a + 1 + g.members.length, 0);
    expect(inUnit).toBeGreaterThanOrEqual(3); // отряды целиком
    expect(count()).toBe(before - inUnit);
    expect(u.fields[F.bothEaters]).toBe(inUnit); // FUN_0812d900: каждый человек — едок «оба»
    expect(u.cmds.items.map(c => c.cls)).toEqual([CMD.goTown, CMD.wait]);
    // в тот же такт: город уже исполнил команду (cCross::vslot2) — на дорогу, дорога сдвинула на 1
    expect(unitCross(u)).toBe(-1);
    expect(r.roads.items[43].units.items[0].point).toEqual([1, 1]);
    let d = 1;
    while (unitCross(u) !== NB && d < 100) { runDays(s, 1); d++; }
    expect(d).toBe(41); // позиция 0 → 41 (точек − 1): 41 сутки дороги с суток выхода
    expect(u.fields[F.province]).toBe(NB + 1);
    runDays(s, 1); // GoTown: на месте — стоянка, команда сделана
    expect(u.currentCmd).toBe(1);
    expect(r.provinces.items[NB].unk40a30).toBe(1); // провинция, где отряд игрока, видна (FUN_081f9ff0)
  });

  it('чужой город на пути — команды заменяются входом (Town_UnitArrives), отряд игрока объявляет войну знакомому', () => {
    const s = start(), g = s.save.game, r = g.realm;
    g.tribes[0].relation[1] = 3; g.tribes[1].relation[0] = 3;
    runDays(s, 1, [{ type: 'march', tribe: 0, from: HOME, to: NB, count: 2 }]); // чужая цель — Enter (режим 1)
    const u = r.realmUnits.items[0];
    expect(u.cmds.items[0]).toMatchObject({ cls: CMD.enter, unk4: ROUTE.enter, unk10: r.provinces.items[NB].town + 1 });
    runDays(s, 39);
    expect(unitCross(u)).toBe(-1);
    runDays(s, 1);
    expect(unitCross(u)).toBe(NB); // 41-е сутки с выхода — как поход
    const ev = runDays(s, 1); // вход в провинцию державы 1: война (cUCMDEnter::vslot2 → cTribe::DeclareWar)
    expect(g.tribes[0].relation[1]).toBe(1);
    expect(g.tribes[1].relation[0]).toBe(1);
    expect(r.realmUnits.items).toHaveLength(0);
    const ep = r.provinces.items[NB].enterPositions.flatMap(e => [...e.men.singles, ...e.men.groups.flatMap(x => [x.leader, ...x.members])]);
    expect(ep.length).toBeGreaterThanOrEqual(2); // люди — в точку входа (cProvince::vslot4)
    expect(r.provinces.items[NB].underAttack).toBe(1);
    expect(r.unk5c0).toBe(1); // счётчик осад Realm +0x5c0 (FUN_081db1a0 → FUN_081fcb00; ✅ c1/arr.tsg эталона: 1)
    expect(ev.some(e => e.type === 'realmMessage' && e.code === 1)).toBe(true);
    // этап 40: сообщение 1 несёт племя отряда (FUN_0806a170 племя не проверяет — проверка у вызывающего): звук tamadas — игроку,
    // хотя хозяин провинции чужой ✅ c1 этапа 30 (stages/40-shell-tails-3/out/part-a-sound.md, З-4)
    expect(ev.find(e => e.type === 'realmMessage' && e.code === 1)).toMatchObject({ tribe: g.playerTribe, province: NB });
  });

  it('сохранение с отрядом на дороге читается и пишется байт в байт (поля в .tsg)', () => {
    const s = ownNeighbour(start());
    runDays(s, 5, [{ type: 'march', tribe: 0, from: HOME, to: NB, count: 4 }]);
    const b = saveGame(s);
    const back = loadGame(b);
    expect(saveGame(loadGame(saveGame(back)))).toEqual(b); // период 2 — члены отрядов при загрузке переворачиваются (Д-1)
    expect(back.save.game.realm.roads.items[43].units.items).toEqual(s.save.game.realm.roads.items[43].units.items);
    expect(back.save.game.realm.realmUnits.items[0].fields).toEqual(s.save.game.realm.realmUnits.items[0].fields);
  });
});

describe('еда в пути — RealmUnit_FeedDays / FeedMan (trade.md)', () => {
  const unitWith = (s: GameState, men: ReturnType<typeof man>[]) => {
    const u = newUnit(0, newCmd(CMD.wait, -1));
    s.save.game.realm.realmUnits.items.push(u);
    for (const m of men) { u.men.singles.push(m); countIn(u, m, selap()); }
    u.fields[F.province] = HOME + 1;
    return u;
  };
  it('хочет есть (food < 250 − max(C,M)): ест из склада отряда, потом из складов провинции; −1 сытости за сутки', () => {
    const s = start(), p = selap();
    const m = man(C.swordsman, 0, 9001, { food: 100 });
    const u = unitWith(s, [m]);
    storeSet(u, 1, 0); storeSet(u, 0, 0);
    const store = s.save.game.realm.provinces.items[HOME].buildings.find(b => b.type === 1)!; // Store1: 40 кукурузы
    const rc = realmCtx(s, ctxOf(s));
    feedDays(rc, u, 1);
    // «оба»: в складах провинции кукурузы 40+90+180 > мяса 90+90 → кукуруза; +CORNSTRENGTH, −1 за сутки
    expect(m.food).toBe(100 + p.CORNSTRENGTH - 1);
    expect(store.stock[0] + s.save.game.realm.provinces.items[HOME].buildings.filter(b => b.type === 18).reduce((a, b) => a + b.stock[0], 0)).toBe(40 + 90 + 180 - 1);
    // склад отряда — сперва
    m.food = 50; storePut(u, 1, 0); u.unkC4 = 100; storeSet(u, 0, 5);
    feedDays(rc, u, 1);
    expect(storeGet(u, 0)).toBe(4);
  });
  it('пустой желудок: HP −STARVINGHPPERDAY·N; все умерли — сообщение 0xf, cUCMDDie, отряд исчезает в городе', () => {
    const s = start(), p = selap();
    const m = man(C.swordsman, 0, 9002, { food: 0, cur: [30, 1, 1, 1] });
    s.save.game.realm.provinces.items[HOME] = { ...s.save.game.realm.provinces.items[HOME], buildings: [] }; // нечего есть
    const u = unitWith(s, [m]);
    const ev: never[] = [];
    const rc = realmCtx(s, ctxOf(s, p, ev));
    expect(feedDays(rc, u, 1)).toBe(false);
    expect(m.cur[0]).toBe(30 - p.STARVINGHPPERDAY);
    m.cur[0] = 1;
    expect(feedDays(rc, u, 2)).toBe(true);
    expect(u.cmds.items.map(c => c.cls)).toEqual([CMD.die]);
    expect(unitCross(u)).toBe(s.save.game.realm.provinces.items[0].town); // на дороге — в город провинции 0 (так в коде)
  });
  it('армия-число не ест', () => {
    const s = start();
    const u = newUnit(5, null); u.fields[F.army] = 10;
    expect(feedDays(realmCtx(s, ctxOf(s)), u, 3)).toBe(false);
  });
});

describe('склад отряда (FUN_080b8xxx) и караван (trade.md)', () => {
  it('склад: положить не больше свободного, взять не больше, клапан снимает излишек по ресурсам', () => {
    const u = newUnit(0, null);
    u.unkC4 = 10;
    expect(storePut(u, 2, 7)).toBe(7);
    expect(storePut(u, 3, 7)).toBe(3);
    expect(storeFree(u)).toBe(0);
    expect(storeTake(u, 2, 100)).toBe(7);
    storeSet(u, 0, 30); // больше предела
    expect(storeFree(u)).toBe(0);
    expect(storeGet(u, 0)).toBe(7); // 30 − (30 + 3 − 10)
    storePut(u, 6, 5); expect(storeGet(u, 6)).toBe(5); // слот 6 — без предела (пайки)
  });

  it('погонщик + 10 лам: вместимость 10·LAMA_LOAD; еда в дорогу (d/C + 1)·едоки; пайки в слоте 6', () => {
    const s = ownNeighbour(start()), p = selap(), r = s.save.game.realm;
    const u = newUnit(0, null);
    r.realmUnits.items.push(u);
    const men = [man(C.lamaDriver, 0, 9100), ...Array.from({ length: 10 }, (_, i) => man(C.lama, 0, 9101 + i))];
    for (const m of men) { u.men.singles.push(m); countIn(u, m, p); }
    expect(u.fields[F.capacity]).toBe(10 * p.LAMA_LOAD);
    expect([u.fields[F.cornEaters], u.fields[F.bothEaters]]).toEqual([10, 1]);
    u.tail[T.provA] = HOME + 1; u.tail[T.provB] = NB + 1; u.tail[T.feedA] = 1;
    u.fields[F.province] = HOME + 1;
    const rc = realmCtx(s, ctxOf(s));
    const d = caravanDays(rc, u);
    expect(d).toBe(42 * 2); // маршрут B → A, удвоенный (только «кормить в A»)
    loadFood(rc, u);
    const corn = (Math.trunc(d / p.CORNSTRENGTH) + 1) * 10, both = Math.trunc(d / p.CORNSTRENGTH) + 1;
    const meat = Math.trunc(both * p.CORNSTRENGTH / p.MEATSTRENGTH);
    expect(rationMeat(u)).toBe(meat);
    expect(rationCorn(u)).toBe(corn + both - Math.trunc(meat * p.MEATSTRENGTH / p.CORNSTRENGTH));
    expect(storeGet(u, 0)).toBe(rationCorn(u));
    u.tail[T.feedB] = 1;
    expect(caravanDays(rc, u)).toBe(42); // оба флага — без удвоения
  });

  it('cUCMDTrade: в провинции игрока выгрузка (кроме пайков), погрузка отмеченного сверх Storage Limit', () => {
    const s = ownNeighbour(start()), p = selap(), g = s.save.game, r = g.realm;
    const idx = march(realmCtx(s, ctxOf(s)), 0, HOME, NB, 0, []);
    expect(idx).toBe(-1); // нет людей
    const u = newUnit(0, null); r.realmUnits.items.push(u);
    for (let i = 0; i < 5; i++) { const m = man(C.lama, 0, 9200 + i); u.men.singles.push(m); countIn(u, m, p); }
    const home = r.provinces.items[HOME];
    u.fields[F.province] = HOME + 1;
    u.tail[T.provA] = HOME + 1; u.tail[T.provB] = NB + 1;
    u.unk28[2] = 1; // грузить дерево в A
    home.storageLimit[2] = 500; // дерева в складах 570 + 210 — сверх предела
    storeSet(u, 3, 20); // привёз камень
    const rc = realmCtx(s, ctxOf(s));
    const stone0 = home.buildings.reduce((a, b) => a + b.stock[3], 0);
    expect(unload(rc, u)).toBe(true);
    expect(home.buildings.reduce((a, b) => a + b.stock[3], 0)).toBe(stone0 + 20);
    runDaysTrade(s, u);
    expect(storeGet(u, 2)).toBe(5 * p.LAMA_LOAD); // погрузил до вместимости (запас 780 > предела 500)
  });

  it('команда caravanTrade ставит маршрут Trade(A), Trade(B), Last и флаги', () => {
    const s = ownNeighbour(start()), r = s.save.game.realm;
    runDays(s, 1, [{ type: 'march', tribe: 0, from: HOME, to: HOME, count: 1 }]);
    const trade = { type: 'caravanTrade', tribe: 0, unit: 0, from: HOME, to: NB, loadHere: [true, false, false, false, false, false], loadThere: [false, false, true, false, false, false], feedHere: true, feedThere: false } as Command;
    const u = r.realmUnits.items[0];
    // без торговца и вместимости кнопка exchange goods серая (FUN_0812dc50, +0xc; ✅ разведка Э: «exchange серая без торговца»)
    expect(runDays(s, 1, [trade]).some(e => e.type === 'unhandled')).toBe(true);
    expect(u.cmds.items.map(c => c.cls)).not.toContain(CMD.trade);
    u.fields[F.traders] = 1; u.fields[F.capacity] = 20; // число: правка — торговец и вместимость ламы
    runDays(s, 1, [trade]);
    expect(u.cmds.items.map(c => c.cls)).toEqual([CMD.trade, CMD.trade, CMD.last]);
    expect(u.unk28).toEqual([1, 0, 0, 0, 0, 0]);
    expect(u.unk2e).toEqual([0, 0, 1, 0, 0, 0]);
    expect(u.tail.slice(0, 4)).toEqual([HOME + 1, NB + 1, 1, 0]);
    runDays(s, 100);
    expect(u.currentCmd).toBeLessThan(3); // ходит по кругу
  });
});

function runDaysTrade(s: GameState, u: ReturnType<typeof newUnit>): void {
  const rc = realmCtx(s, ctxOf(s));
  const prov = s.save.game.realm.provinces.items[u.fields[F.province] - 1];
  const avail = [0, 1, 2, 3, 4, 5].map(r => prov.buildings.filter(b => b.type === 1 || b.type === 18 || b.type === 17).reduce((a, b) => a + b.stock[r], 0));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  void avail;
  loadCargoOf(rc, u);
}
import { loadCargo, storeAmount } from '../src/realm/index.ts';
function loadCargoOf(rc: ReturnType<typeof realmCtx>, u: ReturnType<typeof newUnit>): void {
  const prov = rc.s.save.game.realm.provinces.items[u.fields[F.province] - 1];
  loadCargo(rc, u, [0, 1, 2, 3, 4, 5].map(r => storeAmount(rc.s, prov, r)));
}

describe('карта Realm: знакомство и обзор (FUN_081fc350, FUN_081f9ff0)', () => {
  it('владельцы соседних провинций знакомятся (relation 0 → 3); видны свои и соседние провинции', () => {
    const s = start(), g = s.save.game, r = g.realm, P = r.provinces.items;
    const pairs = r.roads.items.map(x => [P[r.crosses.items[x.fields[0]].province].owner, P[r.crosses.items[x.fields[2]].province].owner])
      .filter(([a, b]) => a !== b);
    for (const [a, b] of pairs) { g.tribes[a].relation[b] = 0; g.tribes[b].relation[a] = 0; } // забыть знакомство
    realmMapReset(s); realmMapDraw(s);
    for (const [a, b] of pairs) { expect(g.tribes[a].relation[b]).toBe(3); expect(g.tribes[b].relation[a]).toBe(3); }
    expect(g.realm.provinces.items[HOME].unk40a30).toBe(1);
    expect(g.realm.provinces.items[NB].unk40a30).toBe(1); // сосед по дороге
    expect(g.realm.provinces.items[6].unk40a30).toBe(0);
  });
});
