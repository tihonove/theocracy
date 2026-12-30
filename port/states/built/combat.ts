// Состояния каталога этапа 8 (движение людей), собранные кодом поверх «новой партии» (startNewGame ядра): в провинцию 25
// (Halls of Freedom) добавлены «консольные» люди — как консоль эталона `man <каста> 0 1` в съёмке маршрутов
// (stages/8-combat/src/routes.py, setup) — на тех же клетках, где они стояли у эталона. Приказ в состоянии не хранится
// (в .tsg его нет — mechanics.md §7): в описании сказано, какой приказ дать (команда manMove / manToBuilding модуля боя)
// и что записано у эталона (tests/combat-routes-oracle.test.ts). Модуль `states` — слой sim: знает только ядро.

import { CASTE_PROPS, CASTES, homeProvince, manExtraOf, menOf, recalcStats, startNewGame, type GameState, type Man, type Params, type Province } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const REASON_PLACED = 3; // число: cMan +0xfc = 3 «стоит на карте» (structs.md)
const TROOP_CASTE_COMM1 = 0x1a; // число: cMan_Comm1 troopCaste по умолчанию — мечник (как createMan экономики)
const DIR_RIGHT = 2; // число: направление 2 — вправо (DAT_085c1060)

/** Наибольший номер человека в сохранении — новые «консольные» люди берут следующие ❓ (как states/built/economy.ts). */
function maxManIndex(s: GameState): number {
  const g = s.save.game;
  const all = [...g.realm.provinces.items.flatMap(p => [...p.men.flatMap(menOf), ...p.enterPositions.flatMap(e => menOf(e.men))]), // этап 77: и люди точек входа
    ...g.realm.realmUnits.items.flatMap(u => menOf(u.men))];
  return all.reduce((a, m) => Math.max(a, m.index), 0);
}

/** «Консольный» человек касты `name` на клетке людей (x, y): копия раба провинции, каста и поля класса по cMan::cMan
 *  (сфера, обзор, сопротивление, лишние поля класса — manExtraOf), характеристики — Man_RecalcStats (новичок) ❓. */
function consoleMan(s: GameState, P: Params, p: Province, name: string, x: number, y: number): Man {
  const c = caste(name), props = CASTE_PROPS[c]!;
  const proto = p.men[0].singles.find(m => m.caste === caste('Slave'))!;
  const m: Man = { ...structuredClone(proto), caste: c, casteField: c, index: maxManIndex(s) + 1, x, y, dir: DIR_RIGHT, doing: 0, building: 0,
    voidPosReason: REASON_PLACED, unk100: 0, sphere: props.sphere, visionBase: props.vision, magicRes: proto.magicRes.map(() => props.resist),
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, unkB1: 0 };
  delete m.workBuilding; delete m.isHighPriest; delete m.formationLeading; delete m.heroId;
  switch (manExtraOf(c)) {
    case 'worker': m.workBuilding = 0; break;
    case 'priest': m.isHighPriest = 0; break;
    case 'leader': m.formationLeading = 1; break;
    case 'hero': m.formationLeading = 1; m.heroId = c === caste('Comm1') ? TROOP_CASTE_COMM1 : 0; break;
  }
  recalcStats(m, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если у племени нет записи ❓
  return m;
}

/** Новая партия (startNewGame) и параметры selap (нужны пересчёту характеристик). */
function begin(start: GameState, env: BuildEnv | undefined): { s: GameState; P: Params; p: Province } {
  if (!env) throw new Error('состояние этапа 8: нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  return { s, P: env.params, p: homeProvince(s.save) };
}
const ALIVE = 0x10000; // число: tribeMask бит 16 «жив» (Man_RecalcStats)
const AXE_OF_NATURE = 15, AXE_BONUS = [50, 0, 20, 0]; // число: mitem 15 и его прибавки HP +50, ATT +20 (✅ B5 setup: maninfo)
/** «Консольный» человек племени `tribe` (консоль эталона `man <каста> <племя> <n>`): качество — этого племени. Им же собирает
 *  людей этап 77 (states/built/commanders-77.ts: всадники, враг тревоги). */
export function tribeMan(s: GameState, P: Params, p: Province, name: string, tribe: number, x: number, y: number, dir: number): Man {
  const m = consoleMan(s, P, p, name, x, y);
  m.tribe = tribe; m.dir = dir; m.unk1a0 = ((1 << tribe) | ALIVE) >>> 0;
  recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если записи нет ❓
  (p.men[tribe] ??= { groups: [], singles: [] }).singles.push(m);
  return m;
}
type Side = readonly (readonly [string, number, number, number])[]; // каста, x, y, dir
/** Бой как у эталона (stages/8-combat/src/battles.py): провинция 25 без своих людей (консоль `killtribe 0`), своя сторона
 *  и враги (племя 1) на клетках и направлениях из трассы на кадр появления врагов. */
export function battle(start: GameState, env: BuildEnv | undefined, own: Side, foe: Side): GameState {
  const { s, P, p } = begin(start, env);
  const made = new Set<Man>();
  for (const [n, x, y, d] of own) made.add(tribeMan(s, P, p, n, 0, x, y, d));
  for (const [n, x, y, d] of foe) made.add(tribeMan(s, P, p, n, 1, x, y, d));
  const l = p.men[0]; // killtribe 0: прочие свои — прочь (образец раба нужен consoleMan — убираем после)
  l.groups = []; l.singles = l.singles.filter(m => made.has(m) || m.caste === caste('MitemObj'));
  return s;
}
const SW = 'Swordsman', AR = 'Archer', SP = 'Spearman';
// число: клетки и направления из трасс эталона (work/8-combat/battles/B*/rep1/trace.jsonl, кадр появления врагов)
const OWN5: Side = [[SW, 118, 240, 4], [SW, 118, 242, 2], [SW, 119, 242, 3], [SW, 119, 240, 2], [SW, 118, 241, 4]]; // число: B2
const FOE5: Side = [[SW, 126, 241, 3], [SW, 126, 243, 1], [SW, 127, 243, 5], [SW, 127, 241, 1], [SW, 125, 242, 1]]; // число: B2
const ARCH5: Side = [[AR, 118, 240, 0], [AR, 118, 242, 3], [AR, 119, 242, 4], [AR, 119, 240, 7], [AR, 118, 241, 7]]; // число: B3
const MIX_OWN: Side = [...OWN5, [AR, 119, 238, 0], [AR, 120, 240, 0], [AR, 120, 238, 7], [SP, 121, 235, 6], [SP, 121, 237, 4]]; // число: B4
const MIX_FOE: Side = [...FOE5, [AR, 124, 238, 4], [AR, 124, 240, 1], [AR, 125, 240, 0], [SP, 123, 236, 5], [SP, 124, 238, 2]]; // число: B4 ❓ (у эталона лучники и копейщики врага появились позже)

function single(start: GameState, env: BuildEnv | undefined, name: string, x: number, y: number): GameState {
  const { s, P, p } = begin(start, env);
  p.men[0].singles.push(consoleMan(s, P, p, name, x, y));
  return s;
}


const GRID = 11, MID = 5; // число: сетка строя 11×11, командир в (5, 5) (cFormationLeader 0x80ae850)
const NEW_TEMPLATES = [-1, 0, 1, 4]; // число: шаблоны сеток нового командира 0…3
/** Отряд строевого командира, как после GROUP в открытой провинции (Man_AddInferior 0x80a7470): сетки 4 × 11×11, командир в
 *  (5, 5), место подчинённого в каждой сетке — (5 + dx, 5 + dy/2) от командира (свободное — кольцами, здесь клетки различны);
 *  максимумы подчинённых — с процентами командира (leadPct). Раскладку по шаблонам и сбор делает команда menGroup модуля боя. */
export function squad(s: GameState, P: Params, p: Province, tribe: number, lead: readonly [string, number, number], men: readonly (readonly [string, number, number])[]): Man {
  const L = tribeMan(s, P, p, lead[0], tribe, lead[1], lead[2], DIR_RIGHT);
  const l = p.men[tribe];
  l.singles.splice(l.singles.indexOf(L), 1);
  const g = { leader: L, members: [] as Man[] };
  l.groups.push(g);
  L.grids = { w: GRID, h: GRID, cells: NEW_TEMPLATES.map(() => new Array<number>(GRID * GRID).fill(0)), tail: NEW_TEMPLATES.map(t => t >>> 0) };
  L.unk1bc = 0; L.unk1bd = 0; L.unk1be = [];
  for (let i = 0; i < NEW_TEMPLATES.length; i++) { L.unk1be.push(MID, MID); L.grids.cells[i][MID + MID * GRID] = L.index; }
  for (const [n, x, y] of men) {
    const m = tribeMan(s, P, p, n, tribe, x, y, DIR_RIGHT);
    l.singles.splice(l.singles.indexOf(m), 1);
    g.members.unshift(m); // в начало списка
    const px = MID + (x - L.x), py = MID + Math.trunc((y - L.y) / 2); // число: y людей — шаг 2
    m.unk1be = [];
    for (let i = 0; i < NEW_TEMPLATES.length; i++) { m.unk1be.push(px >>> 0, py >>> 0); L.grids.cells[i][px + py * GRID] = m.index; }
    recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [100, 100, 100, 100], P, L.leadPct); // число: качество 100 % ❓
  }
  return L;
}
/** Провинция 25 без своих людей (консоль `killtribe 0`): прочь всех своих, кроме сделанных. */
function killtribe0(p: Province, keep: Set<Man>): void {
  const l = p.men[0];
  l.singles = l.singles.filter(m => keep.has(m) || m.caste === caste('MitemObj'));
  l.groups = l.groups.filter(g => keep.has(g.leader));
}
// число: клетки отряда эталона (work/8-combat/squad/start.tsg: командир №280 и мечники №281, 284–287)
const SQUAD_MEN: readonly (readonly [string, number, number])[] = [[SW, 119, 242], [SW, 120, 242], [SW, 120, 240], [SW, 118, 238], [SW, 121, 240]]; // число: клетки
const PALACE = 477; // число: хэндл дворца (Bossbld) провинции 25 новой партии ✅ capture/surrender

export const COMBAT_STATES: readonly BuiltState[] = [
  {
    id: 'move-open',
    title: 'движение: мечник на открытом поле',
    description: 'Новая партия; в провинции 25 мечник (Swordsman) на клетке (123, 234) — как у эталона в съёмке маршрутов. ' +
      'Приказ manMove в (75, 201): длинный путь через карту в лес (маршрут R5) — эталон 799 кадров, 117 шагов ✅ порт так же.',
    build: (s, env) => single(s, env, 'Swordsman', 123, 234), // число: клетки людей из съёмки эталона (routes.py setup)
  },
  {
    id: 'move-around-building',
    title: 'движение: раб за храмом (обход постройки)',
    description: 'Новая партия; в провинции 25 свободный раб (workBuilding 0) на клетке (119, 240). Приказ manMove в (126, 184) — ' +
      'за храм: путь обходит постройку (маршрут R3) — эталон 383 кадра, 59 шагов ✅ порт так же.',
    build: (s, env) => single(s, env, 'Slave', 119, 240), // число: клетка из съёмки эталона
  },
  {
    id: 'move-forest',
    title: 'движение: копейщик через лес',
    description: 'Новая партия; в провинции 25 копейщик (Spearman, скорость 80) на клетке (127, 240). Приказ manMove в (121, 281) — ' +
      'через лес (SPEED_PERCENT_IN_FOREST) (маршрут R4) — эталон 262 кадра, 33 шага ✅ порт так же.',
    build: (s, env) => single(s, env, 'Spearman', 127, 240), // число: клетка из съёмки эталона
  },
  {
    id: 'move-squad',
    title: 'движение: отряд (командир и 4 мечника)',
    description: 'Новая партия; в провинции 25 командир Comm1 на (123, 234) и мечники вокруг — отряд без сеток строя (как в .tsg ' +
      'до GROUP). Команда menGroup (GROUP) соберёт строй; приказ manMove командиру — подчинённым PrepareTeamMove (Follow, ' +
      'mechanics.md §5.4). Строй под командиром на марше — состояние squad-march.',
    build(start, env) {
      const { s, P, p } = begin(start, env);
      const lead = consoleMan(s, P, p, 'Comm1', 123, 234); // число: клетка из съёмки эталона
      p.men[0].groups.push({ leader: lead, members: [] });
      for (const [x, y] of [[125, 234], [121, 234], [123, 236], [123, 232]]) { // число: клетки вокруг командира
        const m = consoleMan(s, P, p, 'Swordsman', x, y);
        p.men[0].groups[p.men[0].groups.length - 1].members.push(m);
      }
      return s;
    },
  },
  {
    id: 'move-enter-building',
    title: 'движение: раб в склад (вход в здание)',
    description: 'Новая партия; в провинции 25 свободный раб на клетке (116, 241). Приказ manToBuilding в Small Store (хэндл 468): ' +
      'путь к следу постройки, вход (mechanics.md §2.4) (маршрут R8) — эталон 677 кадров, 111 шагов, вошёл ✅ порт так же.',
    build: (s, env) => single(s, env, 'Slave', 116, 241), // число: клетка из съёмки эталона
  },
  {
    id: 'squad-march',
    title: 'отряд: командир и 5 мечников на марше',
    description: 'Провинция 25 без своих (killtribe 0); командир Comm1 №1 на (119, 240) и 5 мечников в строю вокруг — как отряд ' +
      'эталона squad/start.tsg после GROUP (максимумы мечников 120/18000/50/40 ✅). Приказ manMove командиру в (128, 234): ' +
      'подчинённые сразу Follow 0xd, разворот к командиру, через +15 кадров — «в ногу» (0xe), командир шагает на +17, все на ' +
      'местах (+9, −6) на +90 — у эталона и порта кадр в кадр ✅ (tests/combat-squad.test.ts, squad/march).',
    build(start, env) {
      const { s, P, p } = begin(start, env);
      const L = squad(s, P, p, 0, ['Comm1', 119, 240], SQUAD_MEN); // число: клетка командира
      killtribe0(p, new Set([L, ...p.men[0].groups.find(g => g.leader === L)!.members]));
      return s;
    },
  },
  {
    id: 'squad-vs-squad',
    title: 'отряд против отряда',
    description: 'Свой отряд (командир и 5 мечников, как squad-march) против отряда племени 1 (командир и 5 мечников у (128, 243)). ' +
      'Бой строем (cFormationLeader::vslot17): командир назначает подчинённым цели — они дерутся в mode 4, сам в охране. ' +
      'У эталона (squad/fight: отряд против 5 мечников) — Victory ×2 ✅; порт — Victory ✅; кадры не сверены (осмотр строя ❓).',
    build(start, env) {
      const { s, P, p } = begin(start, env);
      const L = squad(s, P, p, 0, ['Comm1', 119, 240], SQUAD_MEN); // число: клетка командира
      squad(s, P, p, 1, ['Comm1', 130, 243], [[SW, 128, 243], [SW, 129, 245], [SW, 129, 241], [SW, 128, 241], [SW, 128, 245]]); // число: клетки (squad/fight)
      killtribe0(p, new Set([L, ...p.men[0].groups.find(g => g.leader === L)!.members]));
      return s;
    },
  },
  {
    id: 'capture-palace',
    title: 'захват: мечник у вражеского дворца',
    description: 'Как capture/surrender эталона: игрок сдался (все 20 построек провинции 25 — племени 1, владелец 0), у игрока ' +
      'мечник на (115, 243), враг-мечник племени 1 у (126, 241). Приказ manToBuilding во дворец (477): мечник доходит до стены — ' +
      'дворец становится племени 0, внутрь не входит, сам — в охрану (Guard, враг рядом) ✅ (у эталона через 69/70 кадров).',
    build(start, env) {
      const { s, P, p } = begin(start, env);
      const me = tribeMan(s, P, p, SW, 0, 115, 243, DIR_RIGHT); // число: клетка эталона
      tribeMan(s, P, p, SW, 1, 126, 241, 4); // число: клетка и направление
      for (const b of p.buildings) b.tribe = 1; // «Player surrenders.»: Province_TransferTribe 0 → 1 — и постройки
      killtribe0(p, new Set([me]));
      void PALACE;
      return s;
    },
  },
  {
    id: 'last-defender',
    title: 'поражение: последний защитник',
    description: 'Провинция 25 — единственная у игрока; в ней один свой мечник с HP 20 против двух мечников племени 1. Мечник гибнет → ' +
      'конец боя (50 кадров) → бойцы только у врага → провинция племени 1 (FUN_081c94c0) → окно итогов «Defeat» → выход в Realm → ' +
      'GAME OVER (AZTEC), flow = lost — как B1 р2/B3 р1 эталона ✅ (tests/combat-end.test.ts).',
    build(start, env) {
      const { s, P, p } = begin(start, env);
      const me = tribeMan(s, P, p, SW, 0, 118, 240, DIR_RIGHT); // число: клетка B1
      me.cur[0] = 20; // число: HP 20
      tribeMan(s, P, p, SW, 1, 126, 241, 4); tribeMan(s, P, p, SW, 1, 126, 243, 4); // число: клетки
      killtribe0(p, new Set([me]));
      return s;
    },
  },
  {
    id: 'surrender-fight',
    title: 'капитуляция: раненый враг сдаётся',
    description: 'Как B5 р2: свой мечник с Axe of Nature (HP 170, ATT 60) против мечника племени 1 с HP 39. Проверка капитуляции ' +
      '(раз в 20…50 кадров, ГСЧ): перевес ≥ 10 — «Enemy surrenders.»: враг становится рабом игрока, HP по доле (39/126 → 15/50 ✅).',
    build(start, env) {
      const { s, P, p } = begin(start, env);
      const me = tribeMan(s, P, p, SW, 0, 122, 242, DIR_RIGHT); // число: клетка B5
      me.items = [{ type: AXE_OF_NATURE, flag: 1, handle: 0 }]; me.bonus = [...AXE_BONUS];
      recalcStats(me, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 % ❓
      const foe = tribeMan(s, P, p, SW, 1, 123, 242, 6); // число: клетка и направление B5
      foe.cur[0] = 39; // число: ✅ HP 39 у эталона перед сдачей
      killtribe0(p, new Set([me]));
      return s;
    },
  },
  {
    id: 'fight-1v1',
    title: 'бой: 1 на 1 мечники',
    description: 'Провинция 25 без своих (killtribe 0), свой мечник (118, 240) и мечник племени 1 (126, 241) — бой B1 эталона. ' +
      'Начало боя — сразу (враг виден): оба в Guard, осмотр, сближение, удары 28 раз в 18–19 кадров. Эталон B1: кадр в кадр ✅ ' +
      '(tests/combat-battles-oracle.test.ts).',
    build: (s, env) => battle(s, env, [[SW, 118, 240, 2]], [[SW, 126, 241, 4]]), // число: клетки B1
  },
  {
    id: 'fight-5v5',
    title: 'бой: 5 на 5 мечники',
    description: 'Как B2 эталона: пять мечников против пяти. Эталон B2 rep1/rep2: весь бой кадр в кадр до капитуляции ✅.',
    build: (s, env) => battle(s, env, OWN5, FOE5),
  },
  {
    id: 'fight-archers',
    title: 'бой: 5 лучников против 5 мечников',
    description: 'Как B3: лучники стреляют (cArrow, ARROW_SPEED), мечники сближаются; лучник от удара отскакивает (2 Rnd) — ' +
      'после первого отскока бой у порта и эталона расходится (ГСЧ).',
    build: (s, env) => battle(s, env, ARCH5, FOE5),
  },
  {
    id: 'fight-10v10',
    title: 'бой: 10 на 10 смешанный',
    description: 'Как B4: 5 мечников, 3 лучника, 2 копейщика с каждой стороны (у эталона вражеские лучники и копейщики ' +
      'поставлены консолью позже — здесь сразу ❓).',
    build: (s, env) => battle(s, env, MIX_OWN, MIX_FOE),
  },
  {
    id: 'fight-cannon',
    title: 'бой: пушка по толпе',
    description: 'Своя пушка (Agyus) на (110, 240), семь мечников племени 1 кучей у (126, 241): ядро бьёт клетку цели на 100 % ' +
      'и кольца 1, 2 — на 50 и 25 % (cBullet::vslot2). С эталоном не сверено ❓.',
    build: (s, env) => battle(s, env, [['Agyus', 110, 240, 2]], [...FOE5, [SW, 125, 240, 3], [SW, 127, 239, 3]]), // число: клетки
  },
  {
    id: 'fight-hero-item',
    title: 'бой: герой с предметом против отряда',
    description: 'Герой-мечник (Swordsman_Hero) с Axe of Nature (mitem 15: HP +50, ATT +20 ✅ B5) против трёх мечников племени 1. ' +
      'С эталоном (B5 — обычный мечник с топором) — по формулам; сам бой героя не сверен ❓.',
    build(start, env) {
      const s = battle(start, env, [['Swordsman_Hero', 118, 240, 2]], [[SW, 126, 241, 4], [SW, 126, 243, 4], [SW, 125, 242, 4]]); // число: клетки
      const p = homeProvince(s.save), h = p.men[0].singles.at(-1)!;
      h.items = [{ type: AXE_OF_NATURE, flag: 1, handle: 0 }];
      h.bonus = [...AXE_BONUS];
      recalcStats(h, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], env!.params); // число: качество 100 % ❓
      return s;
    },
  },
];
