// Состояния каталога этапа 10 (Realm): отряды и караваны, дипломатия, автобой. Поверх «новой партии» (startNewGame ядра).
// Что делает игрок — командами модуля Realm через прогон ядра (env.realm — набор с настоящим Realm: поход, караван, Emulate),
// так что движение, груз и итог боя сделали правила порта. Правкой полей (с пометкой) — то, для чего у игрока нет команды
// в начале партии: вторая своя провинция, «консольные» люди, отношения, отряд ИИ на дороге.
// Модуль `states` — слой sim: знает только ядро; числа — свои (показ) или из кода с пометкой «число: …».
// Смотреть: вид `realm` (карта с отрядами), `realm-units` (таблицы отрядов, дорог, отношений), `realm-diplomacy`,
// `realm-info`, `realm-trade`, `win-exit-prov` (окно выхода — Emulate/Escape).

import {
  CASTE_PROPS, CASTES, createRunner, manExtraOf, menOf, startNewGame, type Command, type GameState, type Man, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const SWORD = caste('Swordsman'), LAMA = caste('Lama'), DRIVER = caste('LamaDriver'), TRADER = caste('Trader'), SUN = caste('JudasPriest');
const HOME = 0x19; // число: провинция 25 игрока (Halls of Freedom)
const NB = 31; // число: соседняя провинция 31 (дорога 43, 42 точки; в init.dat — племя 1)
const NB2 = 22; // число: провинция 22 — сосед 31 (дорога 38)
const AXO = 1, HUA = 3; // число: державы 1 Axocopan, 3 Huatepec (TribeName_N)
const REL = { war: 1, neutral: 3, allied: 5 } as const; // число: значения relation (cTribe::RelationName 0x815a600)
const US_PER_MS = 1000; // число: мкс в мс
const NO_SPHERE = 5; // число: cMan+0x1b8 = 5 — не жрец
const N = { march: 5, lamas: 10, battle: 10, priests: 2, escape: 5, enemy: 15, crowd: 640, crowdFoe: 80, gates: 8, army: 60 }; // число: свои размеры показа
const D = { march: 10, caravan: 3 }; // число: суток прокрутки (своё)
const MANA = 100; // число: мана Солнца (своё; как «mannaking 100 sun» сценария autobattle.md)
const TREASURY = 5000; // число: казна игрока для предложений (своё)
const YEAR = 365, WEEK = 7; // число: календарь (год 365 суток), «каждые 7 суток» (Realm_DailyTick)
const ARMY_ROAD = 43, ARMY_POS = 30; // число: дорога 43 (25 ↔ 31), точка на ней (своё)
const DIR_BACK = 0xffffffff; // число: шаг −1 (cRoadUnitItem +0xc, u32)
const ENTER_MODE = 1; // число: режим маршрута cUCMDEnter (this[1] = 1)

/** Свободный номер человека (Man.index): больше всех занятых. */
function nextIndex(s: GameState): () => number {
  let k = 0;
  for (const p of s.save.game.realm.provinces.items) for (const l of p.men) for (const m of menOf(l)) k = Math.max(k, m.index);
  return () => ++k;
}

/** «Консольный» человек касты (как `man <каста> …` эталона): статы новичка (castes.gen.ts), сыт, без места. */
function mkMan(s: GameState, c: number, tribe: number, idx: () => number, o: Partial<Man> = {}): Man {
  const nov = CASTE_PROPS[c]!.novice;
  return {
    caste: c, voidPosReason: 0, unk100: 0, patrol: new Array(18).fill(0), index: idx(), sphere: CASTE_PROPS[c]!.sphere, // число: 18 байт патруля (types.ts)
    bonus: [0, 0, 0, 0], leadPct: [100, 100, 100, 100], cur: [...nov], max: [...nov], xp: 0, food: 200, // число: проценты командира 100; сытость (своё)
    visionBase: CASTE_PROPS[c]!.vision, unk87: 0, magicRes: [0, 0, 0, 0, 0], meleeRes: 0, missileRes: 0, tribe, unk1a0: 0, casteField: c,
    unkB1: 0, dir: 0, doing: 0, cargo: [0, 0, 0, 0, 0, 0, 0], items: [], unkDa: 0, unkDc: 0, poisoned: 0, poisonImmune: 0, building: 0,
    x: 0xffff, y: 0xffff, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0, unk1be: [0, 0, 0, 0, 0, 0, 0, 0], unk28: 0, unk1fe: [255, 255, 255, 255, 255, 255, 255, 255], // число: «без места» 0xffff
    grids: null, ...extra(c), ...o,
  };
}
/** Добавка подкласса (cWorker, жрецы, лидеры, герои) — по кодеку ядра (manExtraOf). */
function extra(c: number): Partial<Man> {
  switch (manExtraOf(c)) {
    case 'worker': return { workBuilding: 0 };
    case 'priest': return { isHighPriest: 0 };
    case 'leader': return { formationLeading: 0 };
    case 'hero': return { formationLeading: 0, heroId: 0 };
    case 'mitem': return { mitem: { unk: 0, item: null } };
    default: return {};
  }
}
function addMen(s: GameState, prov: number, tribe: number, c: number, n: number, o: Partial<Man> = {}): Man[] {
  const idx = nextIndex(s);
  const men = Array.from({ length: n }, () => mkMan(s, c, tribe, idx, o));
  s.save.game.realm.provinces.items[prov].men[tribe].singles.push(...men);
  return men;
}
const relate = (s: GameState, a: number, b: number, r: number) => { s.save.game.tribes[a].relation[b] = r; s.save.game.tribes[b].relation[a] = r; };
/** Вторая своя провинция (правка: owner = 0, люди и постройки прежнего владельца остаются ❓ показ). */
const ownNb = (s: GameState) => { s.save.game.realm.provinces.items[NB].owner = 0; return s; };

function needRealm(env?: BuildEnv): Required<BuildEnv> {
  if (!env?.realm) throw new Error('состояние Realm собирается командами модуля Realm: нужен BuildEnv.realm (src/lab/build-env.ts)');
  return env as Required<BuildEnv>;
}
/** Прогон: пуск, команды, N суток, пауза (как игрок в Realm). */
function play(s: GameState, env: Required<BuildEnv>, cmds: Command[], days: number): Runner {
  const r = createRunner(s, env.realm, env.params);
  r.send({ type: 'resume' });
  for (const c of cmds) r.send(c);
  r.stepBy(0);
  for (let i = 0; i < days; i++) r.stepBy(s.save.game.realm.msPerDay * US_PER_MS);
  r.send({ type: 'pause' });
  r.stepBy(0);
  return r;
}
function battle(s: GameState, priests: boolean): GameState {
  const p = s.save.game.realm.provinces.items[NB];
  for (const l of p.men) { l.groups = []; l.singles = []; }
  addMen(s, NB, 0, SWORD, N.battle); addMen(s, NB, AXO, SWORD, N.battle);
  if (priests) { addMen(s, NB, 0, SUN, N.priests); s.save.game.tribes[0].mana[0] = MANA; }
  return s;
}

export const REALM_STATES: readonly BuiltState[] = [
  {
    id: 'realm-march',
    title: 'Realm: отряд на дороге',
    description: `Провинция 31 — своя (правка owner ❓ показ); команда march: ${N.march} мечников из 25 в 31 (GoTown + Wait), ` +
      `${D.march} суток — отряд на дороге 43 (42 точки), позиция 10 (Road_MoveUnits 📖). Вид realm — точка на дороге.`,
    build(s0, env) {
      const e = needRealm(env), s = ownNb(startNewGame(s0));
      addMen(s, HOME, 0, SWORD, N.march);
      const men = s.save.game.realm.provinces.items[HOME].men[0].singles.slice(-N.march).map(m => m.index);
      play(s, e, [{ type: 'march', tribe: 0, from: HOME, to: NB, count: N.march, men }], D.march);
      return s;
    },
  },
  {
    id: 'realm-caravan-cargo',
    title: 'Realm: караван с грузом',
    description: `Погонщик, ${N.lamas} лам и торговец («консольные» в 25), march в свой город, команда caravanTrade 25 ↔ 31: ` +
      'в 25 грузить дерево (Storage Limit дерева 25 = 100), кормить в 25; ' + `${D.caravan} суток — в пути с деревом и пайками ` +
      '(cUCMDTrade 0x812a8f0, UCMDTrade_LoadFood 0x812c7c0 📖). Вид realm-trade (unit=0) — окно отряда.',
    build(s0, env) {
      const e = needRealm(env), s = ownNb(startNewGame(s0));
      const men = [...addMen(s, HOME, 0, DRIVER, 1), ...addMen(s, HOME, 0, LAMA, N.lamas), ...addMen(s, HOME, 0, TRADER, 1)].map(m => m.index);
      s.save.game.realm.provinces.items[HOME].storageLimit[2] = 100; // число: Storage Limit дерева (своё)
      play(s, e, [{ type: 'march', tribe: 0, from: HOME, to: HOME, count: men.length, men }], 0);
      play(s, e, [{ type: 'caravanTrade', tribe: 0, unit: 0, from: HOME, to: NB, loadHere: [false, false, true, false, false, false],
        loadThere: [false, false, false, false, false, false], feedHere: true, feedThere: false }], D.caravan);
      return s;
    },
  },
  {
    id: 'realm-caravan-hungry',
    title: 'Realm: караван голодает',
    description: 'Как realm-caravan-cargo, затем у людей каравана сытость 0 и склад отряда пуст (правка ❓ показ): со следующих суток — ' +
      'урон STARVINGHPPERDAY в сутки (RealmUnit_FeedMan 📖), сообщение 0xd; все умрут — cUCMDDie.',
    build(s0, env) {
      const s = REALM_STATES[1].build(s0, env);
      const u = s.save.game.realm.realmUnits.items[0];
      for (const m of menOf(u.men)) m.food = 0;
      u.unkA4.fill(0);
      return s;
    },
  },
  {
    id: 'realm-ai-army',
    title: 'Realm: армия Axocopan идёт на провинцию игрока',
    description: `Отряд-армия племени 1 (армия-число ${N.army}, +0x04 📖) на дороге 43 в точке ${ARMY_POS}, шаг −1, команда cUCMDEnter ` +
      'города 25 (режим 1), война 0 ↔ 1 — собран правкой полей (так ИИ шлёт поход, cEmpireAI::Attack 📖). Через 30 суток — вход ' +
      '(Realm_AttackPlayerProvince: армия → люди — шов ИИ, этап 11).',
    build(s0) {
      const s = startNewGame(s0), r = s.save.game.realm;
      relate(s, 0, AXO, REL.war);
      const road = r.roads.items[ARMY_ROAD];
      r.realmUnits.items.push({
        cmds: { step: 3, items: [{ cls: 'cUCMDEnter', unk14: 1, unk4: ENTER_MODE, unk10: r.provinces.items[HOME].town + 1 }] }, currentCmd: 0, // число: шаг коллекции команд (FUN_0812aaa0)
        unkA4: new Array(0x1c).fill(0), unkC4: 0, province: 0, men: { groups: [], singles: [] }, id: 0, // число: 0x1c байт склада
        fields: [NB + 1, 0, 0, 0, AXO, 1, 4, 0, ARMY_POS, 0, road.points.values[ARMY_POS * 2], road.points.values[ARMY_POS * 2 + 1], N.army, 0], // число: поля отряда (src/realm/model.ts F), точка дороги — 2 числа
        unk28: [0, 0, 0, 0, 0, 0], unk2e: [0, 0, 0, 0, 0, 0], tail: [0, 0, 0, 0, 0],
      });
      road.units.items.push({ unit: r.realmUnits.items.length - 1, point: [ARMY_POS, DIR_BACK] });
      return s;
    },
  },
  {
    id: 'realm-dip-war',
    title: 'Realm: война с Axocopan, казна 5000',
    description: `Tribe.relation 0 ↔ 1 = 1, казна игрока ${TREASURY} (правка): в realm-diplomacy (sel=1, dialog=requestPeace, ` +
      'jewels=…) — мир за 120·P (cEmpireAI::AcceptPeace, tribe1.dsc 📖), меньше — отказ (окно cDipTextBox).',
    build(s0) { const s = startNewGame(s0); relate(s, 0, AXO, REL.war); s.save.game.tribes[0].jewel = TREASURY; return s; },
  },
  {
    id: 'realm-dip-neutral',
    title: 'Realm: нейтралитет с Huatepec, казна 5000',
    description: `Tribe.relation 0 ↔ 3 = 3, казна ${TREASURY}: Offer Alliance (690·P, tribe3.dsc 📖), Declare War — без согласия.`,
    build(s0) { const s = startNewGame(s0); relate(s, 0, HUA, REL.neutral); s.save.game.tribes[0].jewel = TREASURY; return s; },
  },
  {
    id: 'realm-ally-10y',
    title: 'Realm: союз с Axocopan 10 лет',
    description: 'Союз 0 ↔ 1, дата союза (modification) — сутки так, что следующие сутки Realm — первые ≥ ALLIED_JOIN_YEARS·365, ' +
      'кратные 7 (selap ALLIED_JOIN_YEARS 📖): на следующих сутках одна провинция Axocopan переходит игроку (Province_Annex 📖).',
    build(s0, env) {
      const s = startNewGame(s0), g = s.save.game;
      relate(s, 0, AXO, REL.allied);
      const T = YEAR * (env?.params.ALLIED_JOIN_YEARS ?? 10), k = Math.ceil(T / WEEK) * WEEK; // число: 10 — selap, если нет env
      g.tribes[0].modification[AXO] = g.realm.day - k; // сутки Realm_DailyTick идут до даты +1: «сегодня» = день состояния
      return s;
    },
  },
  {
    id: 'realm-battle-10x10',
    title: 'Realm: автобой 10 × 10',
    description: `В провинции 31 (Axocopan) — ${N.battle} мечников игрока и ${N.battle} мечников племени 1 (правка, «консоль» ❓ показ): ` +
      'вход и окно выхода (win-exit-prov) — Emulate/Escape; пример autobattle.md: пулы 280 и 280.',
    build(s0) { return battle(startNewGame(s0), false); },
  },
  {
    id: 'realm-battle-priests',
    title: 'Realm: автобой 10 × 10 и 2 жреца Солнца, мана 100',
    description: `Как realm-battle-10x10 + ${N.priests} жреца Солнца игрока, мана Солнца ${MANA}: жрец за ману — 120 силы, ` +
      'списание min(мана, 20) за ход (Province_BattleTurn 📖).',
    build(s0) { return battle(startNewGame(s0), true); },
  },
  {
    id: 'realm-escape',
    title: 'Realm: бегство — 5 против 15, сосед 22 свой',
    description: `В провинции 31 — ${N.escape} мечников игрока и ${N.enemy} племени 1; провинция 22 — своя (правка): Escape — ` +
      'один ход, отряд к случайному соседнему городу игрока (25 или 22), провинция — Axocopan (Province_EmulatedEscape 📖).',
    build(s0) {
      const s = startNewGame(s0), p = s.save.game.realm.provinces.items[NB];
      for (const l of p.men) { l.groups = []; l.singles = []; }
      addMen(s, NB, 0, SWORD, N.escape); addMen(s, NB, AXO, SWORD, N.enemy);
      s.save.game.realm.provinces.items[NB2].owner = 0;
      return s;
    },
  },
  {
    id: 'realm-after-emulate',
    title: 'Realm: итог Emulate 10 × 10',
    description: 'realm-battle-10x10 и команда provinceEmulate (кнопка Emulate окна выхода): ходы до исчезновения стороны, ' +
      'провинция и люди — победителю (Province_EmulatedBattle 📖); ГСЧ — с зерна загрузки.',
    build(s0, env) {
      const e = needRealm(env), s = battle(startNewGame(s0), false);
      play(s, e, [{ type: 'provinceEmulate', tribe: 0, province: NB }], 0);
      return s;
    },
  },
  {
    id: 'realm-enemy-gates',
    title: 'Realm: враг у ворот провинции игрока',
    description: `${N.gates} мечников племени 1 в точке входа провинции 25 (EnterPosition.men, cProvince::vslot4 📖), «под атакой» ` +
      '(+0x40a31 = 1): так кончается Realm_AttackPlayerProvince; вход в провинцию — бой (этап 8).',
    build(s0) {
      const s = startNewGame(s0), p = s.save.game.realm.provinces.items[HOME];
      const idx = nextIndex(s);
      p.enterPositions[0].men.singles.push(...Array.from({ length: N.gates }, () => mkMan(s, SWORD, AXO, idx)));
      p.underAttack = 1;
      relate(s, 0, AXO, REL.war);
      void NO_SPHERE;
      return s;
    },
  },
  {
    id: 'realm-big-escape',
    title: 'Realm: бегство 640 человек — в отряд уходят 500',
    description: `Как realm-escape, но своих — ${N.crowd}, врагов — ${N.crowdFoe}: после хода Escape живых больше 500, лишние гибнут по одному, ` +
      'случайные (FUN_081e9f00 ✅ этап 108); в отряде Realm — 500 живых и тела погибших.',
    build(s0) {
      const s = startNewGame(s0), p = s.save.game.realm.provinces.items[NB];
      for (const l of p.men) { l.groups = []; l.singles = []; }
      addMen(s, NB, 0, SWORD, N.crowd); addMen(s, NB, AXO, SWORD, N.crowdFoe);
      s.save.game.realm.provinces.items[NB2].owner = 0;
      return s;
    },
  },
];
