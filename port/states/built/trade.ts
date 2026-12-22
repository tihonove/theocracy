// Состояния каталога этапа 16, кусок Б (торговля целиком): свои отряды-караваны у города Halls of Freedom (25), собранные
// командами модуля Realm (march — как лагерь Caravan Camp + выход в Realm: отряд в городе; caravanCargo — окно груза Tharm1;
// caravanTrade — маршрут Tharm2) поверх новой партии. Люди — «консольные» (как `man lama 0 1` эталона, наборы этапа 10 R0/C0).
// Смотреть: вид realm (карта), realm-unitreq (список отрядов в точке), realm-unitcmd (Caravan Command Panel), realm-trade
// (Transportation Panel: unit, dest, pinfo, price). Модуль `states` — слой sim: только ядро; числа — свои (показ) с пометкой.

import { CASTE_PROPS, CASTES, createRunner, isStore, manExtraOf, menOf, startNewGame, type Command, type GameState, type Man } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const LAMA = caste('Lama'), DRIVER = caste('LamaDriver'), TRADER = caste('Trader'), SLAVE = caste('Slave'), SWORD = caste('Swordsman');
const HOME = 0x19; // число: провинция 25 (Halls of Freedom)
const NB = 31, NB2 = 19; // число: провинции 31 и 19 — свои (правка owner, как R0 этапа 10: консоль `owner 0`)
const AXO = 1; // число: держава Axocopan (TribeName_1)
const ALLIED = 5; // число: relation «союз» (cTribe::RelationName 0x815a600)
const US_PER_MS = 1000; // число: мкс в мс
const N = { lamas: 10, caravan: 3, swords: 5, many: 7 }; // число: свои размеры показа (как R0/C0 этапа 10)
const CARGO = { corn: 30, meat: 10, wood: 50 }; // число: свой груз показа (ящики Tharm1)
const R = { corn: 0, meat: 1, wood: 2 }; // число: ресурсы 0…2 (склад отряда +0xa4)
const ROAD_DAYS = 3; // число: суток в пути (своё)
const FOOD = 200; // число: сытость (своё)

/** Свободный номер человека (Man.index): больше всех занятых. */
function nextIndex(s: GameState): () => number {
  let k = 0;
  for (const p of s.save.game.realm.provinces.items) for (const l of p.men) for (const m of menOf(l)) k = Math.max(k, m.index);
  // этап 40: и люди отрядов Realm (вышедшие из лагеря) — иначе номера повторялись, эталон не грузил (cManIndexArray::Alloc2Index)
  for (const u of s.save.game.realm.realmUnits.items) for (const m of menOf(u.men)) k = Math.max(k, m.index);
  return () => ++k;
}
/** «Консольный» человек касты: статы новичка (castes.gen.ts), сыт, без места (как `man <каста>` эталона). */
function mkMan(c: number, idx: () => number): Man {
  const nov = CASTE_PROPS[c]!.novice, ex = manExtraOf(c);
  return {
    caste: c, voidPosReason: 0, unk100: 0, patrol: new Array(18).fill(0), index: idx(), sphere: CASTE_PROPS[c]!.sphere, // число: 18 байт патруля (types.ts)
    bonus: [0, 0, 0, 0], leadPct: [100, 100, 100, 100], cur: [...nov], max: [...nov], xp: 0, food: FOOD, // число: проценты командира 100
    visionBase: CASTE_PROPS[c]!.vision, unk87: 0, magicRes: [0, 0, 0, 0, 0], meleeRes: 0, missileRes: 0, tribe: 0, unk1a0: 0, casteField: c,
    unkB1: 0, dir: 0, doing: 0, cargo: [0, 0, 0, 0, 0, 0, 0], items: [], unkDa: 0, unkDc: 0, poisoned: 0, poisonImmune: 0, building: 0,
    x: 0xffff, y: 0xffff, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0, unk1be: [0, 0, 0, 0, 0, 0, 0, 0], unk28: 0, unk1fe: [255, 255, 255, 255, 255, 255, 255, 255], // число: «без места» 0xffff
    grids: null,
    ...(ex === 'worker' ? { workBuilding: 0 } : ex === 'priest' ? { isHighPriest: 0 } : ex === 'leader' ? { formationLeading: 0 } : ex === 'hero' ? { formationLeading: 0, heroId: 0 } : {}),
  };
}

export function needRealm(env?: BuildEnv): Required<BuildEnv> {
  if (!env?.realm) throw new Error('состояние собирается командами модуля Realm: нужен BuildEnv.realm (src/lab/build-env.ts)');
  return env as Required<BuildEnv>;
}
/** Команды в такте (Realm на паузе — окна торговли запирают время), затем `days` суток. */
function play(s: GameState, env: Required<BuildEnv>, cmds: Command[], days = 0): void {
  const r = createRunner(s, env.realm, env.params);
  r.send({ type: days ? 'resume' : 'pause' });
  for (const c of cmds) r.send(c);
  r.stepBy(0);
  for (let i = 0; i < days; i++) r.stepBy(s.save.game.realm.msPerDay * US_PER_MS);
  r.send({ type: 'pause' });
  r.stepBy(0);
}
/** Отряд из новых людей в городе 25 (march 25 → 25 — люди лагеря выходят отрядом, ждут в городе): одиночки кастей `cs`;
 *  ламы — группой с погонщиком (клавиша G эталона: у лам вожак — погонщик, наборы R0/C0 этапа 10 ✅). */
export function camp(s: GameState, env: Required<BuildEnv>, cs: number[], lamas = 0): number {
  const idx = nextIndex(s), men = cs.map(c => mkMan(c, idx)), l = s.save.game.realm.provinces.items[HOME].men[0];
  l.singles.push(...men);
  const ids = men.map(m => m.index);
  if (lamas) {
    const leader = mkMan(DRIVER, idx), members = Array.from({ length: lamas }, () => mkMan(LAMA, idx));
    l.groups.push({ leader, members } as typeof l.groups[number]);
    ids.unshift(leader.index);
  }
  // march порта пересчитывает вместимость до добавления последнего (одиночки/группы) — сутки в городе (RealmUnit_FeedDays —
  // пересчёт) доводят её до суммы, как у отряда эталона после выхода из лагеря (C0: L — 200 ✅); входящие этапа 10
  play(s, env, [{ type: 'march', tribe: 0, from: HOME, to: HOME, count: ids.length, men: ids }], 1);
  return s.save.game.realm.realmUnits.items.length - 1;
}
const campL = (s: GameState, e: Required<BuildEnv>) => camp(s, e, [], N.lamas);
const campT = (s: GameState, e: Required<BuildEnv>) => camp(s, e, [TRADER], N.caravan);
const own = (s: GameState, ...ps: number[]) => { for (const p of ps) s.save.game.realm.provinces.items[p].owner = 0; return s; };
/** C0 этапа 10: L, S, W, T у города 25; 31 и 19 — свои. */
function four(s0: GameState, env?: BuildEnv): GameState {
  const e = needRealm(env), s = own(startNewGame(s0), NB, NB2);
  campL(s, e); camp(s, e, [SLAVE]); camp(s, e, new Array<number>(N.swords).fill(SWORD)); campT(s, e);
  return s;
}
/** Этап 40: n отрядов у города 25 (4 как C0 + рабы по одному) — список cUnitReq с прокруткой при n > 5. */
export function tradeUnitsAt25(s0: GameState, env: BuildEnv | undefined, n: number): GameState {
  const e = needRealm(env), s = four(s0, env);
  for (let i = 0; i < n - 4; i++) camp(s, e, [SLAVE]); // число: 4 отряда уже есть
  return s;
}
const cargo = (unit: number, resource: number, delta: number): Command => ({ type: 'caravanCargo', tribe: 0, unit, resource, delta });
const route = (unit: number): Command => ({ type: 'caravanTrade', tribe: 0, unit, from: HOME, to: NB, loadHere: [false, false, true, false, false, false],
  loadThere: [true, false, false, false, false, false], feedHere: true, feedThere: false });

export const TRADE_STATES: readonly BuiltState[] = [
  {
    id: 'trade-camp', title: 'Торговля: погонщик и 10 лам у города 25',
    description: 'Отряд L (march 25 → 25: погонщик + 10 лам, вместимость Σ груза лам 📖 — 200): один отряд в точке — клик выделяет, второй — ' +
      'Transportation Panel Tharm1 (вид realm-trade, unit=0).',
    build(s0, env) { const e = needRealm(env), s = startNewGame(s0); campL(s, e); return s; },
  },
  {
    id: 'trade-trader', title: 'Торговля: торговец, погонщик и 3 ламы у города 25; 31 своя',
    description: 'Отряд T (как C0 этапа 10): в Caravan Command Panel к своей 31 доступны Wait, Enter и exchange goods (canOrder 📖 ✅ кадр cmd-T-31); ' +
      'вид realm-unitcmd&unit=0&dest=31&modules=realm=original; realm-trade&unit=0&dest=31 — Tharm2.',
    build(s0, env) { const e = needRealm(env), s = own(startNewGame(s0), NB); campT(s, e); return s; },
  },
  {
    id: 'trade-four', title: 'Торговля: 4 отряда у города 25 (как C0)',
    description: 'L, S (раб), W (5 мечников), T; 31 и 19 — свои: клик по городу — список cUnitReq из 4 строк (вид realm-unitreq), значки отрядов ' +
      'по кастам (nepesegl/s/h/t 📖 ✅ кадр list4).',
    build: four,
  },
  {
    id: 'trade-seven', title: 'Торговля: 7 отрядов у города 25 — список с прокруткой',
    description: '7 отрядов (L, S, W, T и 3 раба): в cUnitReq 5 строк из 7, бегунок высотой (h − 4)·5/7 (FUN_082cf1b0 📖, не сверено ❓); scroll=2 — с третьей строки.',
    build(s0, env) { const e = needRealm(env), s = four(s0, env); for (let i = 0; i < N.many - 4; i++) camp(s, e, [SLAVE]); return s; }, // число: 4 отряда уже есть
  },
  {
    id: 'trade-cargo', title: 'Торговля: L с грузом (окно груза Tharm1)',
    description: `caravanCargo: кукуруза +${CARGO.corn}, мясо +${CARGO.meat}, дерево +${CARGO.wood} (из складов 25; Tharm1::Process 0x82d67b0 📖 ✅ сценарий trade-c0) — ` +
      'ящики, Sum1 (занято/вместимость), Sum2 (склады 25), дни корма (realm-trade&unit=0).',
    build(s0, env) {
      const e = needRealm(env), s = startNewGame(s0), u = campL(s, e);
      play(s, e, [cargo(u, R.corn, CARGO.corn), cargo(u, R.meat, CARGO.meat), cargo(u, R.wood, CARGO.wood)]);
      return s;
    },
  },
  {
    id: 'trade-route', title: 'Торговля: маршрут T 25 ↔ 31 задан (Tharm2 — нажатые переключатели)',
    description: 'caravanTrade (деструктор cTradeVOTharm2 📖 ✅ сценарий trade-c0): грузить дерево в 25, кукурузу в 31, кормить в 25; суток не прошло — ' +
      'отряд в городе: realm-trade&unit=0&dest=31 — переключатели нажаты по флагам отряда.',
    build(s0, env) { const e = needRealm(env), s = own(startNewGame(s0), NB), u = campT(s, e); play(s, e, [route(u)]); return s; },
  },
  {
    id: 'trade-road', title: `Торговля: караван T в пути (${ROAD_DAYS} суток)`,
    description: 'После маршрута — сутки идут: отряд на дороге (+0x10 = 0) — в Tharm1 ящики серые (FUN_08080a50 📖), имя — «on road»? (subject +0x24 у отряда ' +
      'в пути — ❓), Caravan Command Panel: exchange серая.',
    build(s0, env) { const e = needRealm(env), s = own(startNewGame(s0), NB), u = campT(s, e); play(s, e, [route(u)], ROAD_DAYS); return s; },
  },
  {
    id: 'trade-stores-full', title: 'Торговля: склады 25 полны — выгрузить нельзя',
    description: 'L с деревом 50; ёмкость складов 25 = запасу (FUN_081d4510 = 0): min ящика = груз (▼ не выгружает), Sum2 — запас/запас.',
    build(s0, env) {
      const e = needRealm(env), s = startNewGame(s0), u = campL(s, e);
      play(s, e, [cargo(u, R.wood, CARGO.wood)]);
      for (const b of s.save.game.realm.provinces.items[HOME].buildings) if (isStore(b)) b.capacity = b.stock.slice(0, 6).reduce((a, x) => a + x, 0); // число: 6 ресурсов
      return s;
    },
  },
  {
    id: 'trade-ally', title: 'Торговля: союз с Axocopan, W у города 25',
    description: 'Отношение 0 ↔ 1 = союз; Caravan Command Panel W к провинции Axocopan (32): чужая, но союзная — путь через неё есть (canOrder 📖, ✅ m5 этапа 10).',
    build(s0, env) {
      const e = needRealm(env), s = startNewGame(s0);
      s.save.game.tribes[0].relation[AXO] = ALLIED; s.save.game.tribes[AXO].relation[0] = ALLIED;
      camp(s, e, new Array<number>(N.swords).fill(SWORD));
      return s;
    },
  },
  {
    id: 'trade-slave', title: 'Торговля: раб у города 25 (Tharm0)',
    description: 'Отряд без лам (вместимость 0): Transportation Panel режим Tharm0 (ablak.raw), Caravan Command Panel — exchange серая.',
    build(s0, env) { const e = needRealm(env), s = startNewGame(s0); camp(s, e, [SLAVE]); return s; },
  },
];
