// Состояния каталога этапа 93 (руины испанцев — «разрушить» cBuilding::vslot59 0x81b8600; stages/93-spain-ruins/out/research.md).
// Основа — новая партия; владелец, племя построек, стройки и люди — правкой полей (как mk-start.ts сцен эталона enter, enter-men,
// capture ✅). Само разрушение делают правила порта: вход в провинцию испанцев (core/step.ts), захват в открытой провинции
// (combat/capture.ts). Смотреть: view=play&cmd=enterProvince:province=41 (или 25) — после входа щелчок по постройке: сколько
// осталось доставить. Модуль `states` — слой sim: только ядро.
import {
  addManToList, addToSlots, BUILDING_TYPES, CASTES, costOf, createManObject, manIndexAllocator, menOf, ruinBuilding, startNewGame,
  type Building, type GameState, type Man, type Province,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const PORT41 = 41, HOME = 25; // число: Lizard Harbour (сцена enter ✅) и Halls of Freedom (сцена capture ✅)
const PLAYER = 0, SPAIN = 6; // число: племена
const SQUAD = 12, SLAVES = 6; // число: мечников у входа; рабов внутри и столько же снаружи (сцена enter-men)
const INVADERS = 24, GUARDS = 2; // число: мушкетёров в 25 и мечников игрока (почти без защиты — как сцена capture)
const PLACED = 3; // число: +0xfc — 3 «стоит на карте»
const NO_PLACE = 0xffff; // число: координата «места нет» — вход расставит
const HIGH = 0.9, LOW = 0.3; // число: недоставленная доля цены — выше и ниже 70 %
const NONE_TYPES = ['Quarry', 'GoldMine', 'JadeMine']; // r93-mines: типы с пустым vslot59
const caste = (n: string): number => CASTES.indexOf(n);

const prov = (s: GameState, i: number): Province => s.save.game.realm.provinces.items[i];
const params = (env?: BuildEnv) => { if (!env) throw new Error('состояние этапа 93: нужен env (параметры)'); return env.params; };
type Maker = (n: string, tribe: number) => Man;
const maker = (s: GameState, env?: BuildEnv): Maker => {
  const idx = manIndexAllocator(s.save), P = params(env);
  return (n, tribe) => createManObject(caste(n), tribe, idx(), s.save.game.tribes[tribe].unkRect, P, s.rng.main);
};

/** Провинция 41 — испанцев; все постройки целы, кроме двух: недоставлено 90 % и 30 % цены. */
function spanish(s0: GameState, env?: BuildEnv): GameState {
  const s = startNewGame(s0), p = prov(s, PORT41), P = params(env);
  p.owner = SPAIN;
  for (const b of p.buildings) Object.assign(b, { tribe: SPAIN, underConstruction: 0, stage: 2, stock: b.stock.map(() => 3), needLeft: costOf(b.type, P) }); // число: готова, запас 3
  const farms = p.buildings.filter(b => BUILDING_TYPES[b.type] === 'Farm1');
  [HIGH, LOW].forEach((k, i) => Object.assign(farms[i], { underConstruction: 1, stage: 0, needLeft: costOf(farms[i].type, P).map(v => Math.trunc(v * k)) }));
  return s;
}

/** Отряд игрока у точки входа 41. */
function atGate(s: GameState, env?: BuildEnv): GameState {
  const p = prov(s, PORT41), mk = maker(s, env);
  for (let i = 0; i < SQUAD; i++) addManToList(p.enterPositions[0].men, mk('Swordsman', PLAYER));
  p.underAttack = 1; s.save.game.realm.unk5c0++;
  return s;
}

/** Рабы испанцев: по одному внутри первых построек и по одному приписанному снаружи. */
function staffed(s: GameState, env?: BuildEnv): GameState {
  const p = prov(s, PORT41), mk = maker(s, env);
  p.buildings.slice(0, SLAVES).forEach((b: Building) => {
    for (const inside of [true, false]) {
      const m = mk('Slave', SPAIN);
      m.x = m.y = NO_PLACE; m.workBuilding = b.index; b.assignedMen[m.caste]++;
      if (inside) { m.building = b.index; addToSlots(b, m.index); b.menInside++; }
      addManToList(p.men[SPAIN], m);
    }
  });
  return s;
}

/** 25 игрока: защиты почти нет, испанцы на карте у города — победят и захватят на глазах у игрока. */
function invaded(s0: GameState, env?: BuildEnv): GameState {
  const s = startNewGame(s0), p = prov(s, HOME), mk = maker(s, env), l = p.men[PLAYER];
  l.groups = [];
  l.singles = l.singles.filter(m => m.caste === caste('Slave')).slice(0, SLAVES);
  const put = (n: string, tribe: number, k: number, x: number, y: number) => {
    const m = mk(n, tribe); m.x = x + (k % 6) * 2; m.y = y + Math.trunc(k / 6) * 2; m.voidPosReason = PLACED; addManToList(p.men[tribe], m); // число: рядами по 6 через клетку
  };
  for (let k = 0; k < GUARDS; k++) put('Swordsman', PLAYER, k, 129, 204); // число: клетка записи a-newgame (этап 73)
  for (let k = 0; k < INVADERS; k++) put('Musketas', SPAIN, k, 126, 210); // число: рядом с ней
  return s;
}

const at41 = 'Смотреть: view=play&cmd=enterProvince:province=41 — щелчок по постройке показывает, сколько материала осталось.';
export const R93_STATES: readonly BuiltState[] = [
  {
    id: 'r93-enter', title: 'Вход отрядом в провинцию испанцев: целые постройки становятся руинами',
    description: `41 — испанцев, постройки целы (запас 3), две фермы строятся (недоставлено ${HIGH * 100} % и ${LOW * 100} % цены); у входа ${SQUAD} мечников игрока. При входе ` + // число: проценты
      `все постройки — развалины (стадия 3), запасы 0, осталось доставить не больше 70 % цены (ферма с 30 % — без изменений) ✅ сцена enter. ${at41}`,
    build: (s, env) => atGate(spanish(s, env), env),
  },
  {
    id: 'r93-enter-men', title: 'Вход в провинцию испанцев: их рабы внутри построек погибают',
    description: `Как r93-enter, и ${SLAVES} рабов испанцев внутри построек, ${SLAVES} приписанных снаружи: внутри — погибают, снаружи — без работы ✅ сцена enter-men. ${at41}`,
    build: (s, env) => atGate(staffed(spanish(s, env), env), env),
  },
  {
    id: 'r93-mines', title: 'Вход в провинцию испанцев: шахты не разрушаются',
    description: 'Как r93-enter, но три постройки 41 — каменоломня, золотая и нефритовая шахты: vslot59 у них пустой — запасы и стадия прежние ' +
      `✅ сцена enter (все 16 типов). ${at41}`,
    build(s0, env) {
      const s = atGate(spanish(s0, env), env), p = prov(s, PORT41);
      const all = s.save.game.realm.provinces.items.flatMap(q => q.buildings);
      NONE_TYPES.forEach((n, i) => { // постройка того же типа из другой провинции (у шахт в файле свои поля — месторождение)
        const { index, x, y, stock } = p.buildings[i];
        p.buildings[i] = { ...structuredClone(all.find(b => BUILDING_TYPES[b.type] === n)!), index, x, y, stock, tribe: SPAIN };
      });
      return s;
    },
  },
  {
    id: 'r93-capture', title: 'Испанцы захватывают Halls of Freedom на глазах у игрока',
    description: `25 игрока: ${GUARDS} мечника и ${SLAVES} рабов против ${INVADERS} мушкетёров. Защитники гибнут или сдаются, бой кончается — 25 у испанцев, все постройки, ` +
      'кроме каменоломни, — развалины, запасы 0, needLeft ≤ 70 % цены ✅ сцены capture, capture-pop. Смотреть: view=play&cmd=enterProvince:province=25 (и подождать).',
    build: (s, env) => invaded(s, env),
  },
  {
    id: 'r93-ruined', title: 'Провинция после испанцев у игрока: восстановить дешевле — 70 % цены',
    description: 'Как r93-enter, но разрушение уже прошло и 41 — игрока (отбил): у построек «осталось» 70 % цены. Смотреть: view=play&cmd=enterProvince:province=41.',
    build(s0, env) {
      const s = spanish(s0, env), p = prov(s, PORT41), mk = maker(s, env);
      for (const b of p.buildings) { ruinBuilding(p, b, params(env)); b.tribe = PLAYER; }
      p.owner = PLAYER;
      for (let i = 0; i < SLAVES; i++) { const m = mk('Slave', PLAYER); m.x = m.y = NO_PLACE; addManToList(p.men[PLAYER], m); }
      return s;
    },
  },
  {
    id: 'r93-realm', title: 'Испанцы у ворот Halls of Freedom, провинция закрыта: переход владельца на Realm',
    description: `25 игрока, рабы (${SLAVES}) внутри построек. Команда provinceChangeOwner:province=25,tribe=6 (как автобой) — рабы внутри погибают, постройки — развалины, ` +
      'needLeft ≤ 70 % цены ✅ lose-spain (этап 28). Смотреть: view=play&cmd=provinceChangeOwner:province=25,tribe=6.',
    build(s0) {
      const s = startNewGame(s0), p = prov(s, HOME);
      const slaves = menOf(p.men[PLAYER]).filter(m => m.caste === caste('Slave')).slice(0, SLAVES);
      slaves.forEach((m, i) => { const b = p.buildings[i]; m.building = m.workBuilding = b.index; b.assignedMen[m.caste]++; addToSlots(b, m.index); b.menInside++; });
      return s;
    },
  },
];
