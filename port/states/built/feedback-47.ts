// Состояния каталога этапа 47, замечание 21 (stages/47-feedback-9/out/research-21.md): логово лам (Lamal, cBld_Lamal) —
// раб учится на погонщика, погонщик внутри получает лам (рождение каждые LLAIR_LAMA_BIRTH суток), 10 человек в логове —
// ламы снаружи, полный погонщик — приказ «выйти». Новая партия → 25 → логово в клетке (33, 103) — как у эталона (консоль
// `building lamalair`, щелчок (250, 470) вида 2 → логово 629 ✅ x21a); постройка готова сразу, как у консоли (правка полей:
// стройка снята). Люди — командами (assignWorkers — то, что шлёт «+» панели); «вошли», готовый погонщик (консоль
// `man lamadriver 0 1`) и ламы его отряда — правкой полей: каталог собирается без карт провинций, дойти люди не могут.
// Модуль `states` — слой sim: знает только ядро.
import {
  addManToList, BUILDING_TYPES, createManObject, createRunner, manIndexAllocator, readSave, saveGame, startNewGame,
  type Building, type Command, type GameState, type Man, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const SLAVE = 25, LAMA = 28, DRIVER = 30; // число: касты раб, лама, погонщик (CASTES)
export const FB47_LAIR_AT = { x: 33, y: 103 }; // число: клетка логова 629 у эталона x21a
export const FB47_SLAVES = 10; // число: «+» раба ×10 (сценарий a10 эталона) — мест логова LLAIR_ROOM_FOR_PEOPLE
export const FB47_LAMAS9 = 9; // число: лам у «почти полного» погонщика — LAMADRIVER_INFERIORS − 1
const BORN_OUTSIDE = 2; // число: +0xfc = 2 — «из здания» (vslot55: родилась снаружи логова)
const DAY = 86400; // число: секунд в сутках (таймер рождения +0x230 — в секундах)

class Run {
  readonly r: Runner;
  readonly s: GameState;
  private readonly env: BuildEnv;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 47: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.env = env;
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.do({ type: 'enterProvince', province: HOME });
    this.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('Lamal'), ...FB47_LAIR_AT });
    const b = this.lair;
    b.underConstruction = 0; b.stage = 2; b.needLeft.fill(0); // число: стадия 2 — готово (консоль ставит готовое)
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  get lair(): Building {
    const b = this.p.buildings.find(x => x.type === BUILDING_TYPES.indexOf('Lamal'));
    if (!b) throw new Error('fb47: логова нет');
    return b;
  }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  /** Новый человек племени (консоль `man <каста> 0 1`): объект ядра без места, в конец списка (FUN_08147b60). */
  man(caste: number): Man {
    const m = createManObject(caste, TRIBE, manIndexAllocator(this.s.save)(), this.s.save.game.tribes[TRIBE].unkRect, this.env.params, this.s.rng.main);
    addManToList(this.p.men[TRIBE], m);
    return m;
  }
  /** Внутрь логова (cProvince::EnterBuilding vslot35: +0xe9 := постройка, в список людей постройки) — правка полей. */
  inside(m: Man): this {
    const b = this.lair;
    m.building = b.index; b.workers.push(m.index); b.menInside++;
    return this;
  }
  /** «+» раба ×n (свободных не хватает — добавить, как консоль `man slave 0 k`) и все вошли. */
  slaves(n: number): this {
    const free = this.p.men[TRIBE].singles.filter(m => m.caste === SLAVE && !m.workBuilding && !m.building).length;
    for (let k = free; k < n; k++) this.man(SLAVE);
    this.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: this.lair.index, caste: SLAVE, count: n });
    for (const m of this.p.men[TRIBE].singles) if (m.workBuilding === this.lair.index && !m.building) this.inside(m);
    return this;
  }
  /** Готовый погонщик (консоль `man lamadriver 0 1`), «+» погонщика (assignWorkers), вошёл. */
  driver(): Man {
    const d = this.man(DRIVER);
    this.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: this.lair.index, caste: DRIVER, count: this.lair.assignedMen[DRIVER] + 1 });
    if (d.workBuilding !== this.lair.index) throw new Error('fb47: погонщик не назначен');
    this.inside(d);
    return d;
  }
  /** n лам в отряде погонщика (как рождённые vslot15: внутри, пока в логове меньше мест; иначе снаружи). */
  lamas(d: Man, n: number, room: number): this {
    const g = this.p.men[TRIBE].groups.find(x => x.leader === d)!;
    for (let k = 0; k < n; k++) {
      const l = createManObject(LAMA, TRIBE, manIndexAllocator(this.s.save)(), this.s.save.game.tribes[TRIBE].unkRect, this.env.params, this.s.rng.main);
      g.members.push(l);
      if (this.lair.menInside < room) this.inside(l); else { l.voidPosReason = BORN_OUTSIDE; l.unk100 = this.lair.index; }
    }
    return this;
  }
  get done(): GameState { this.do({ type: 'leaveProvince' }); this.s.save = readSave(saveGame(this.s)); return this.s; }
}

const look = 'Смотреть: view=play&cmd=enterProvince:province=25 (логово — щелчок по нему в ближнем виде), время — в Realm.';

export const FB47_STATES: readonly BuiltState[] = [
  {
    id: 'fb47-lair',
    title: 'Логово лам готово, никого не назначено, Realm (замечание 21)',
    description: 'Новая партия → 25: логово лам (Lamal) в клетке (33, 103) — как у эталона x21a (консоль building lamalair), ' +
      'готово (правка полей: стройка снята). Таймер обучения +0x220 = LAMADRIVER_LEARN_IN_DAYS сут, рождения +0x230 = ' +
      'LLAIR_LAMA_BIRTH сут ✅ x21a. «+» раба (767, 271) — назначить раба; «+» погонщика (695, 271). ' + look,
    build: (s, env) => new Run(s, env).done,
  },
  {
    id: 'fb47-lair-slave',
    title: 'Логово лам, один раб внутри, Realm: через LAMADRIVER_LEARN_IN_DAYS суток — погонщик, снаружи (замечание 21)',
    description: 'Как fb47-lair, «+» раба ×1 (assignWorkers), раб внутри (правка полей). Realm: через 120 сут раб — погонщик ' +
      '(Man_CloneAsCaste, номер прежний), назначен логову (AssignMan по vslot20 = 0x1e), в закрытой провинции — снаружи ' +
      '✅ x21a. При входе в провинцию погонщик идёт в логово; лама — каждые 100 сут, пока он внутри. ' + look,
    build: (s, env) => new Run(s, env).slaves(1).done,
  },
  {
    id: 'fb47-lair-slaves10',
    title: 'Логово лам, десять рабов внутри, Realm: погонщик за каждые 120 суток, все — снаружи (замечание 21)',
    description: 'Как fb47-lair, «+» раба ×10 (свободных рабов 25 не хватает — добавлены, как консоль man slave), все внутри ' +
      '(правка полей). Обучение — по одному за срок: последний раб в местах логова (School vslot13) 📖. Новые погонщики в ' +
      'закрытой провинции снаружи, лам не получают (vslot64 ищет только не-командиров) 📖. ' + look,
    build: (s, env) => new Run(s, env).slaves(FB47_SLAVES).done,
  },
  {
    id: 'fb47-lair-free-driver',
    title: 'Логово лам и свободный готовый погонщик (не назначен), Realm: «+» погонщика (замечание 21)',
    description: 'Как fb47-lair, плюс готовый погонщик (консоль man lamadriver 0 1 — объект ядра, без места: при входе встаёт ' +
      'как все), никуда не назначен. В провинции: щелчок по логову → «+» погонщика (695, 271) — назначен (cVOBldMIB::Notify: ' +
      'сперва командиры), идёт в логово; в Realm — лама каждые 100 сут 📖 (сценарий drv эталона). ' + look,
    build(s, env) { const run = new Run(s, env); run.man(DRIVER); return run.done; },
  },
  {
    id: 'fb47-lair-driver',
    title: 'Логово лам, готовый погонщик внутри, Realm: лама каждые LLAIR_LAMA_BIRTH суток (замечание 21)',
    description: 'Как fb47-lair, готовый погонщик (консоль man lamadriver 0 1 — объект ядра), «+» погонщика (assignWorkers: ' +
      'сперва командиры — cVOBldMIB::Notify), внутри (правка полей). Realm: через 100 сут — лама внутри логова в его отряде ' +
      '(cAnimalBuilding::vslot15) 📖. ' + look,
    build(s, env) { const run = new Run(s, env); run.driver(); return run.done; },
  },
  {
    id: 'fb47-lair-driver9',
    title: 'Логово лам: погонщик и 9 лам внутри (10 из 10 мест), до ламы сутки, Realm (замечание 21)',
    description: 'Как fb47-lair-driver, в отряде погонщика 9 лам внутри логова (объекты ядра, правка полей), таймер рождения ' +
      '+0x230 = 1 сут. Realm: на следующие сутки десятая лама — СНАРУЖИ (мест нет: menInside = LLAIR_ROOM_FOR_PEOPLE; +0xfc = 2, ' +
      '+0x100 = логово), погонщик полный (LAMADRIVER_INFERIORS); ещё через 100 сут — приказ «выйти» (FUN_080a8b60), лам больше ' +
      'нет 📖. ' + look,
    build(s, env) {
      const run = new Run(s, env), d = run.driver();
      run.lamas(d, FB47_LAMAS9, env!.params.LLAIR_ROOM_FOR_PEOPLE);
      run.lair.birthTimer = DAY;
      return run.done;
    },
  },
  {
    id: 'fb47-lair-full2',
    title: 'Логово лам: полный погонщик (10 лам) и второй погонщик внутри, до ламы сутки, Realm (замечание 21)',
    description: 'Как fb47-lair-driver9, но лам 10 (десятая снаружи) и второй готовый погонщик внутри после него. Realm: на ' +
      'следующие сутки первый (полный) — приказ «выйти» (FUN_080a8b60) и пропуск, лама — второму (по порядку мест +0x94); ' +
      'в логове мест нет — лама снаружи 📖. В провинции полный погонщик выходит. ' + look,
    build(s, env) {
      const run = new Run(s, env), d = run.driver();
      run.lamas(d, FB47_LAMAS9 + 1, env!.params.LLAIR_ROOM_FOR_PEOPLE);
      // место для второго погонщика: последняя лама внутри — снаружи (правка полей)
      const b = run.lair, last = run.p.men[TRIBE].groups.find(g => g.leader === d)!.members.filter(m => m.building === b.index).at(-1)!;
      b.workers.splice(b.workers.indexOf(last.index), 1); b.menInside--;
      last.building = 0; last.voidPosReason = BORN_OUTSIDE; last.unk100 = b.index;
      run.driver();
      run.lair.birthTimer = DAY;
      return run.done;
    },
  },
];
