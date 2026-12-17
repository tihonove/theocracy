// Состояния каталога этапа 71, замечание 39 (stages/71-feedback-15/out/research-39.md): «юнитов „ювелир“ невозможно
// выделить». Новая партия, провинция 25 (своя на старте Prophecy). Люди — «консольные» (createManObject, как `man <каста> 0 1`
// эталона); ювелирная (Goldsmith1) ставится командой ядра «build» (проверка места по карте — нет карт, без проверки) и
// достраивается правкой полей, как консоль эталона `building goldsmith1` + Shift (готовая постройка). Модуль `states` — слой
// sim: знает только ядро.
import {
  addManToList, addToSlots, BUILDING_TYPES, createManObject, createRunner, manIndexAllocator, readSave, saveGame, startNewGame,
  type Building, type Command, type GameState, type Man, type Province,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { MAGIC_AT, priestsVsFoes } from './magic.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
export const FB71_JEWELER = 14; // число: каста cMan_Kezmuves (CASTES, «craftsman», ювелир)
const SLAVE = 25; // число: каста раба (CASTES)
const GOLDSMITH = BUILDING_TYPES.indexOf('Goldsmith1');
const SCHOOL3 = BUILDING_TYPES.indexOf('School3');
/** Клетки построек — свободное место у центра 25 (как лагерь этапа 66 — FB66_CAMP_AT). */
export const FB71_GOLDSMITH_AT = { x: 42, y: 79 }; // число: клетка (свободна — лагерь этапа 66 в ней же)
export const FB71_SCHOOL_AT = { x: 46, y: 83 }; // число: клетка рядом с ювелирной (своё, подмостки — stages/71-feedback-15/out/assumptions.md)
/** Касты рабочих и мастеров (cWorker и его наследники — stages/1-code-map/out/game/units.md) и прочие не-бойцы. */
export const FB71_WORKERS: readonly number[] = [
  25, 8, 14, 15, 19, 20, 30, 29, // число: касты Slave, Builder, Kezmuves, Farmer, Woodc, Miner, LamaDriver, MoJaguar (CASTES)
  0, 21, 22, 23, 24, // число: касты жрецов JudasPriest…JudasPriest5 (cWorker)
  7, 31, 32, // число: касты Governor, Spy, Trader
];
export const FB71_JEWELERS = 3; // число: ювелиров в ювелирной — своё значение сцены

class Run {
  readonly s: GameState;
  readonly env: BuildEnv;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 71: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.env = env;
  }
  get p(): Province { return this.s.save.game.realm.provinces.items[HOME]; }
  private idx?: () => number;
  man(caste: number): Man {
    this.idx ??= manIndexAllocator(this.s.save);
    const m = createManObject(caste, TRIBE, this.idx(), this.s.save.game.tribes[TRIBE].unkRect, this.env.params, this.s.rng.main);
    addManToList(this.p.men[TRIBE], m);
    return m;
  }
  /** Готовая постройка типа `type` в клетке `at`: команда ядра build (как щелчок игрока), затем стройка завершена правкой полей. */
  building(type: number, at: { x: number; y: number }): Building {
    const r = createRunner(this.s, this.env.play!, this.env.params, undefined, this.env.world);
    const cs: Command[] = [{ type: 'enterProvince', province: HOME }, { type: 'build', tribe: TRIBE, province: HOME, building: type, ...at }, { type: 'leaveProvince' }];
    for (const c of cs) r.send(c);
    const bad = r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    const b = this.p.buildings.at(-1)!;
    b.underConstruction = 0; b.stage = 2; b.needLeft = b.needLeft.map(() => 0); b.constructTicksLeft = 0; // число: стадия картинки 2 — готова
    return b;
  }
  /** Назначить на постройку (cProvince::vslot60: место работы, AssignedMen +1) и, если inside, — внутрь (cProvince::vslot35). */
  work(m: Man, b: Building, inside: boolean): Man {
    m.workBuilding = b.index; b.assignedMen[m.caste]++;
    if (inside) { m.building = b.index; addToSlots(b, m.index); b.menInside++; }
    return m;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

const look = 'Смотреть: view=play, cmd=enterProvince:province=25 — люди у центра 25; щелчок по человеку и рамка.';

export const FB71_STATES: readonly BuiltState[] = [
  {
    id: 'fb71-jeweler-out',
    title: 'Ювелир (Kezmuves) без места работы в 25, вне здания (замечание 39)',
    description: 'Новая партия, в 25 «консольный» ювелир (`man kezmuves 0 1` эталона) — одиночка, места работы нет. ' + look,
    build: (s, env) => { const r = new Run(s, env); r.man(FB71_JEWELER); return r.done; },
  },
  {
    id: 'fb71-jeweler-work',
    title: `${FB71_JEWELERS} ювелира за работой в ювелирной 25 (замечание 39)`,
    description: `Новая партия, в 25 готовая ювелирная (Goldsmith1) в клетке (${FB71_GOLDSMITH_AT.x}, ${FB71_GOLDSMITH_AT.y}), ` +
      `${FB71_JEWELERS} ювелира назначены на неё и внутри (+0xe9 = ювелирная), раб назначен. При входе в 25 оригинал выселяет всех ` +
      'из построек (FUN_081ca040), работники идут на место работы и входят. ' + look,
    build: (s, env) => {
      const r = new Run(s, env), b = r.building(GOLDSMITH, FB71_GOLDSMITH_AT);
      for (let i = 0; i < FB71_JEWELERS; i++) r.work(r.man(FB71_JEWELER), b, true);
      r.work(r.man(SLAVE), b, true);
      return r.done;
    },
  },
  {
    id: 'fb71-jeweler-walk',
    title: 'Ювелир назначен на ювелирную 25, но вне её (идёт на работу) (замечание 39)',
    description: 'Как fb71-jeweler-work, но ювелир снаружи: место работы — ювелирная, в постройку не вошёл. ' + look,
    build: (s, env) => {
      const r = new Run(s, env), b = r.building(GOLDSMITH, FB71_GOLDSMITH_AT);
      r.work(r.man(FB71_JEWELER), b, false);
      return r.done;
    },
  },
  {
    id: 'fb71-jeweler-school',
    title: 'School3 учит ювелиров: 3 раба внутри (замечание 39)',
    description: `Новая партия, в 25 готовые ювелирная и School3 (клетка ${FB71_SCHOOL_AT.x}, ${FB71_SCHOOL_AT.y}), обучаемая каста — ` +
      'Kezmuves (0xe), 3 раба назначены и внутри. Ювелиры появляются из школы по сроку обучения (KEZMUVES_LEARN_IN_DAYS_IN_3). ' + look,
    build: (s, env) => {
      const r = new Run(s, env);
      r.building(GOLDSMITH, FB71_GOLDSMITH_AT);
      const sc = r.building(SCHOOL3, FB71_SCHOOL_AT);
      sc.school = { learnTimer: 0, educatedCaste: FB71_JEWELER, educateCount: 0 };
      for (let i = 0; i < FB71_JEWELERS; i++) r.work(r.man(SLAVE), sc, true);
      return r.done;
    },
  },
  {
    id: 'fb71-castes',
    title: 'Все касты рабочих и мастеров в 25 (по одному), вне зданий (замечание 39)',
    description: `Новая партия, в 25 по одному «консольному» человеку касты ${FB71_WORKERS.join(', ')} — одиночки без места ` +
      'работы. Проверка: каждого можно выделить щелчком и рамкой. ' + look,
    build: (s, env) => { const r = new Run(s, env); for (const c of FB71_WORKERS) r.man(c); return r.done; },
  },
];

// ---------------------------------------------------------------- замечание 40: звёзды жреца звёзд (Stars1 Charge of the Stars)
// Рецепт — stages/71-feedback-15/out/research-40.md §3: как magic-stars этапа 9 (priestsVsFoes, states/built/magic.ts) — свои
// только жрецы звёзд, враги — мечники племени 1, мана 2000 в каждой сфере. Заклинания в состоянии нет (в .tsg его нет): что
// колдовать — в описании.
const STARS = 2; // число: сфера Stars (Tribe.mana / Man.sphere)
/** Враг вплотную к жрецу (2 клетки людей справа от MAGIC_AT.priest; клетка отряда эталона — проходима). Враг — жрец Солнца
 *  племени 1 (не боец: мечник вплотную убивает жреца за время концентрации, ≈ 70 кадров). */
export const FB71_STARS1_NEAR_FOE = [[120, 240]] as const; // число: клетка (MAGIC_AT.squad[2])
const lookStars = 'Смотреть: вид magic (modules=combat=original,magic=original, cmd=enterProvince:province=25): выделить жреца, ' +
  'кнопка 1 Charge of the Stars, правая по врагу. Звёзды вспыхивают ' +
  'в пути по линии жрец → цель ±50 px и летят веером сквозь цель (cSpell_Stars1::vslot9 0x8266fa0 📖 ✅ кадры эталона stars1x3).';

export const FB71_STARS1_STATES: readonly BuiltState[] = [
  {
    id: 'magic-stars1-fan',
    title: 'магия: три жреца звёзд у врагов — Charge of the Stars веером (замечание 40)',
    description: 'В провинции 25 свои люди убраны; три жреца Stars (JudasPriest3) на (118, 240), (118, 242), (119, 238), враги — ' +
      'мечники племени 1 на (126, 241), (126, 243), (127, 243); мана 2000. Кнопка 1 Charge of the Stars каждому жрецу по врагу ' +
      '(126, 241): три веера по 50 звёзд. ' + lookStars,
    build: (st, env) => priestsVsFoes(st, env, [{ sphere: STARS, at: MAGIC_AT.priest }, { sphere: STARS, at: MAGIC_AT.priest2 },
      { sphere: STARS, at: MAGIC_AT.priest3 }]),
  },
  {
    id: 'magic-stars1-near',
    title: 'магия: жрец звёзд, враг вплотную — Charge of the Stars (замечание 40)',
    description: 'В провинции 25 свои люди убраны; жрец Stars на (118, 240), враг — жрец Солнца (JudasPriest) племени 1 на ' +
      '(120, 240), в двух клетках (не боец — не убьёт жреца за время концентрации); мана 2000. Кнопка 1 по врагу: веер шире ' +
      '(±50 px вокруг близкой цели), звёзды пролетают сквозь врага и дальше. ' + lookStars,
    build: (st, env) => priestsVsFoes(st, env, [{ sphere: STARS, at: MAGIC_AT.priest }], FB71_STARS1_NEAR_FOE, undefined, 'JudasPriest'),
  },
];
