// Состояния каталога этапа 25 — «живая карта» (stages/25-animations/out/anim.md, anim-ufo.md): поверх «новой партии»
// (startNewGame ядра) или состояний соседей (бой этапа 8, экономика этапа 7, магия этапа 9) — камера ближнего/дальнего вида
// (Province.viewX/viewY +0x40dc0/4, enterView +0x40b30 📖) и, где нужно, владелец провинции (вход — только в свою). Живого
// (птицы, анимации карты, вспышки) в сохранении нет: всё встаёт при входе — адрес лаборатории
// `view=anim-<вид>&state=built/<id>&modules=…&cmd=enterProvince:province=<p>&t=<такты>` (out/how-to-run.md этапа 25).
// Модуль `states` — слой sim: знает только ядро; числа — с пометкой «число: …».

import { BUILDING_TYPES, CASTE_PROPS, CASTES, homeProvince, menOf, recalcStats, startNewGame, type Building, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { COMBAT_STATES } from './combat.ts';
import { ECONOMY_STATES } from './economy.ts';
import { MAGIC_STATES } from './magic.ts';

const PLAYER = 0; // число: племя игрока Prophecy (✅ .tsg эталона)
const NEAR = 0, FAR = 1; // число: вид провинции +0x40b30 — 0 ближний, 1 дальний

/** Провинция `prov`: владелец — игрок, камера (x, y) в виде `view`. */
function camera(s: GameState, prov: number, x: number, y: number, view = NEAR): GameState {
  const p = s.save.game.realm.provinces.items[prov];
  p.owner = PLAYER; p.viewX = x; p.viewY = y; p.enterView = view;
  return s;
}
const fresh = (s0: GameState, prov: number, x: number, y: number, view = NEAR): GameState => camera(startNewGame(s0), prov, x, y, view);

/** Состояние соседа по имени (тот же код сборки). */
function from(list: readonly BuiltState[], id: string): BuiltState['build'] {
  const b = list.find(x => x.id === id);
  if (!b) throw new Error(`нет состояния ${id}`);
  return b.build;
}

const SLAVE = CASTES.indexOf('Slave');
/** `n` свободных рабов провинции (на карте, не в постройке) — внутрь постройки `b` (назначены и вошли — как после assignWorkers и
 *  прихода; поля как magic.ts этапа 9): building, workBuilding, assignedMen, workers, menInside 📖. */
function inside(p: Province, b: Building, n: number): void {
  const free = p.men[PLAYER].singles.filter(m => m.caste === SLAVE && !m.building).slice(0, n);
  if (free.length < n) throw new Error(`состояние этапа 25: свободных рабов ${free.length} < ${n}`);
  for (const m of free) {
    m.building = b.index; m.doing = 0; m.workBuilding = b.index;
    b.assignedMen[SLAVE]++; b.workers.push(m.index); b.menInside++;
  }
}
const firstOf = (p: Province, type: string, pred: (b: Building) => boolean = () => true): Building => {
  const b = p.buildings.find(x => x.type === BUILDING_TYPES.indexOf(type) && pred(x));
  if (!b) throw new Error(`состояние этапа 25: нет постройки ${type}`);
  return b;
};

/** Стрелок боя «пушка по толпе» (fight-cannon этапа 8) другой касты: каста, поля класса (сфера, обзор, сопротивление) и
 *  характеристики — как у консольного человека этой касты (Man_RecalcStats, новичок) ❓. */
function reshoot(s: GameState, env: BuildEnv | undefined, caste: string): GameState {
  const c = CASTES.indexOf(caste), props = CASTE_PROPS[c]!;
  const m = menOf(homeProvince(s.save).men[PLAYER]).find(x => x.caste === CASTES.indexOf('Agyus')) as Man;
  m.caste = c; m.casteField = c; m.sphere = props.sphere; m.visionBase = props.vision; m.magicRes = m.magicRes.map(() => props.resist);
  if (caste === 'MainMusketeer') m.formationLeading = 1; // число: cFormationLeader +0x20c, как consoleMan этапа 8
  recalcStats(m, s.save.game.tribes[PLAYER]?.unkRect ?? [100, 100, 100, 100], env!.params); // число: качество 100 %, если записи нет ❓
  return s;
}

/** Камера боя провинции 25 этапа 8: стрелок (110, 240) — точка (3536, 2390), толпа у (126, 241) — (4032, 2400) (точка клетки
 *  (u − v)·16, (u + v)·10); середина (3784, 2390) минус пол-окна 800×546. */
const BATTLE_CAM = { x: 3384, y: 2117 }; // число: камера на клетках (110…127, 239…243)

export const ANIM_STATES: readonly BuiltState[] = [
  {
    id: 'anim-water-25',
    title: 'живая карта: вода, рыбы и утки провинции 25 (как w25)',
    description: 'Новая партия; камера провинции 25 (3370, 960) — вода у берега (сцена w25 эталона: «до» — t01 с той же камерой ✅ ' +
      '14 кадров окна 0 расхождений). Вход → вода (счётчик воды = кадрам с входа), cMapAnim jump1/chick1/chick2 (ключ), птицы.',
    build: s0 => fresh(s0, 25, 3370, 960), // число: провинция и камера сцены w25
  },
  {
    id: 'anim-far-25',
    title: 'живая карта: дальний вид провинции 25 (как g25)',
    description: 'Новая партия; провинция 25 в дальнем виде (enterView 1), камера дальнего вида (340, 192). Птицы шагают и в ' +
      'дальнем виде, но не рисуются; вода стоит (счётчик воды — только в ближнем) ✅ g25.',
    build: s0 => fresh(s0, 25, 340, 192, FAR), // число: камера дальнего вида сохранений эталона «Coord1 340;192»
  },
  {
    id: 'anim-swarm-25',
    title: 'живая карта: рой raj1 (режим Alfa) в провинции 25',
    description: 'Новая партия; камера провинции 25 (1619, 910) на рое raj1.spn (2019, 1183) — режим +0x1c = 3, PutAnimBitmapAlfa ' +
      '(полупрозрачно) 📖; рядом mocsar (ключ). С эталоном не сверено ❓ (в сценах w25/h25/k25 роя в окне не было).',
    build: s0 => fresh(s0, 25, 1619, 910), // число: точка raj1 25 − пол-окна
  },
  {
    id: 'anim-swarm-15',
    title: 'живая карта: провинция 15 — рои raj1, рыбы jump1 (провинция отдана игроку)',
    description: 'Новая партия; провинция 15 отдана игроку (owner 0), камера (5078, 1615) на рое raj1 (5478, 1888) и рыбах jump1 ' +
      '(5464, 1877) — Alfa и ключ вместе 📖. С эталоном не сверено ❓.',
    build: s0 => fresh(s0, 15, 5078, 1615), // число: точка raj1 провинции 15 − пол-окна
  },
  {
    id: 'anim-map-22',
    title: 'живая карта: провинция 22 — рыбаки, лодки, дым (отдана игроку)',
    description: 'Новая партия; провинция 22 отдана игроку, камера (5350, 2050): cshalasz1, halasz1, mehek1, mos1, jump1, рой raj1 — ' +
      'разные спрайты data/mapanim (ключ и Alfa) 📖. С эталоном не сверено ❓.',
    build: s0 => fresh(s0, 22, 5350, 2050), // число: провинция 22, камера на точках .anim
  },
  {
    id: 'anim-edge-25',
    title: 'живая карта: птицы у края карты провинции 25',
    description: 'Новая партия; камера провинции 25 в левом верхнем углу (0, 0): птицы, ушедшие за край мира птиц ' +
      '(mapW = W·96 − 48, mapH = ⌊H·60/2⌋ − 30), появляются с другой стороны (cBird::vslot2 📖, ✅ память w25).',
    build: s0 => fresh(s0, 25, 0, 0), // число: угол карты
  },
  {
    id: 'anim-build-25',
    title: 'живая карта: стройка лесопилки с рабами (как k25)',
    description: 'Состояние econ-build-hut этапа 7 (фундамент Hut, стройка на середине); 8 рабов — внутри стройки (правка полей: ' +
      'building, workers, assignedMen 📖). Слои стройки: слой k включён при k·2 < строителей внутри (cBuilding::vslot6 📖, ✅ k25 — ' +
      'стройка 629, слои 0, 1). Камеру вид anim-bld ставит на постройку с включённым слоем.',
    build(s0, env) {
      const s = from(ECONOMY_STATES, 'econ-build-hut')(s0, env), p = homeProvince(s.save);
      const b = firstOf(p, 'Hut', x => x.underConstruction !== 0);
      for (const m of menOf(p.men[PLAYER])) if (m.building === b.index) { m.building = 0; m.workBuilding = 0; } // число: 0 — вне постройки
      b.workers = []; b.menInside = 0; b.assignedMen[SLAVE] = 0;
      inside(p, b, 8); // число: 8 рабов (как econ-build-hut)
      return s;
    },
  },
  {
    id: 'anim-farms-25',
    title: 'живая карта: фермы с рабами (как h25)',
    description: 'Новая партия; во все фермы Farm1 провинции 25 — по 2 раба внутрь (правка полей: building, workers, assignedMen 📖). ' +
      'Слои группы 4 «работает» включены: vslot61 → vslot62 (назначены) и слой j < мастеров + рабов внутри (cBuilding::vslot6 📖, ' +
      '✅ h25 — слой 6 фермы 465). Камера (4900, 1500) — над фермами, как h25.',
    build(s0) {
      const s = fresh(s0, 25, 4900, 1500), p = homeProvince(s.save); // число: камера сцены h25
      for (const b of p.buildings.filter(x => x.type === BUILDING_TYPES.indexOf('Farm1'))) inside(p, b, 2); // число: 2 раба на ферму
      return s;
    },
  },
  {
    id: 'anim-barrack-25',
    title: 'живая карта: казарма учит мечников (свой vslot6 Barrack1, как r25)',
    description: 'Новая партия; в казарму Barrack1 провинции 25 — 2 раба внутрь, обучаемая каста — мечник (0x1a) (правка полей: ' +
      'building, workers, assignedMen, school.educatedCaste 📖). Слои extraAnimGroupLen группы мечника (9…11): vslot61 → школьный ' +
      'vslot62 (educateForever и назначен раб) и j < рабов внутри (cBld_Barrack1::vslot6 0x82dc9a0 📖, ✅ r25 — слой 9 казармы 475). ' +
      'Камера (3200, 2400) — как r25.',
    build(s0) {
      const s = fresh(s0, 25, 3200, 2400), p = homeProvince(s.save); // число: камера сцены r25
      const b = firstOf(p, 'Barrack1');
      if (b.school) b.school.educatedCaste = CASTES.indexOf('Swordsman');
      inside(p, b, 2); // число: 2 раба — слои 9 и 10
      return s;
    },
  },
  {
    id: 'anim-mine-22',
    title: 'живая карта: золотая шахта (свой vslot6 GoldMine, как m22)',
    description: 'Новая партия, провинция 22 — своя (владелец — игрок), камера (3100, 3600) на золотой шахте №408. Слой 0 (gold.spn) ' +
      'на стадиях 0/1 включён всегда (+0x190 = 1, cBld_GoldMine::vslot6 0x8286090 📖, ✅ m22); остальные — по рабам и рудокопам ' +
      'внутри (их нет). Племя построек провинции — как в новой партии (палитра слоя по племени) ❓.',
    build: s0 => fresh(s0, 22, 3100, 3600), // число: провинция 22 и камера сцены m22
  },
  {
    id: 'anim-cannon',
    title: 'живая карта: вспышка и взрыв пушки (cAnimUFO gunshoot / gunboom)',
    description: 'Состояние fight-cannon этапа 8 (своя пушка Agyus на (110, 240), семь мечников племени 1 у (126, 241)), камера на ' +
      'бою. Выстрел → вспышка gunshoot.spn (Add, кадр = направление + 8·k, 64 кадра), ядро долетело → взрыв gunboom.spn (28 ' +
      'кадров) в точке клетки цели (cBullet::vslot2 📖). С эталоном кадром не сверено ❓.',
    build: (s0, env) => camera(from(COMBAT_STATES, 'fight-cannon')(s0, env), 25, BATTLE_CAM.x, BATTLE_CAM.y), // число: провинция 25
  },
  {
    id: 'anim-musket',
    title: 'живая карта: вспышка и взрыв мушкета (musketshoot / musketboom)',
    description: 'Как anim-cannon, но стрелок — мушкетёр Musketas (каста 18): вспышка musketshoot.spn (17 кадров на направление), ' +
      'по живой цели — musketboom.spn (9 кадров) 📖. С эталоном не сверено ❓.',
    build: (s0, env) => camera(reshoot(from(COMBAT_STATES, 'fight-cannon')(s0, env), env, 'Musketas'), 25, BATTLE_CAM.x, BATTLE_CAM.y), // число: провинция 25
  },
  {
    id: 'anim-mainmusket',
    title: 'живая карта: вспышка ведущего мушкетёра (MainMusketeer)',
    description: 'Как anim-musket, стрелок — MainMusketeer (каста 37): своя таблица смещений вспышки DAT_0866f3a0 📖. С эталоном не ' +
      'сверено ❓.',
    build: (s0, env) => camera(reshoot(from(COMBAT_STATES, 'fight-cannon')(s0, env), env, 'MainMusketeer'), 25, BATTLE_CAM.x, BATTLE_CAM.y), // число: провинция 25
  },
  {
    id: 'anim-priest',
    title: 'живая карта: жрец Sun колдует (фаза 0 — анимация *_cast)',
    description: 'Состояние magic-sun этапа 9 (жрец Sun на (118, 240) у врагов, мана с запасом). Приказ Arms of the Father (без ' +
      'цели) → фаза 0: жрец играет doing 7 (anim *_cast.spn), объект заклинания в фазе 0 ничего не рисует (cSpell::vslot3 ' +
      '0x8158790: только искры StartConc — в Prophecy их нет 📖). Камеру вид anim-priest ставит на жреца.',
    build: (s0, env) => from(MAGIC_STATES, 'magic-sun')(s0, env),
  },
];
