// Состояния каталога этапа 76, замечание человека 45 (stages/76-pyramid-priest/out/research.md): «в построенную пирамиду не
// может зайти жрец её школы». Новая партия, провинция 25 (своя на старте Prophecy). Пирамиды ставятся командой ядра «build»
// (как щелчок игрока; места на карте 25 — свободные по placeError: малая — (44, 83), большая — (46, 97)) и достраиваются
// правкой полей (как консоль эталона `building …` + Shift). Жрецы — «консольные» (createManObject, как `man <сфера>priest 0 1`
// эталона), без места на карте — при входе в 25 их ставит ядро. Назначение — командой экономики assignWorkers (как «+» MIB),
// «вошёл» — правкой полей (cProvince::EnterBuilding vslot35: +0xe9 := постройка, в список людей постройки).
// Сохранение у жреца места работы не держит (cMan_JudasPriest::vslot37 0x823dbd0 — без +0x20c; конструктор из потока ставит 0) 📖:
// состояние проходит через writeSave/readSave (как сохранение и загрузка), поэтому у жреца после сборки места работы нет; выход
// из 25 (каждый do) снимает жрецов с работы — AssignedMen пирамиды 0 (как у оригинала ✅ записи этапа 76, сцены a и b).
// Модуль `states` — слой sim: знает только ядро.
import {
  addManToList, addToSlots, BUILDING_TYPES, CASTES, createManObject, createRunner, manIndexAllocator, readSave, saveGame, startNewGame,
  type Building, type Command, type GameState, type Man, type Province,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const SLAVE = CASTES.indexOf('Slave');
/** Клетки пирамид: свободны на карте 25 новой партии (placeError, этап 76: перебор клеток 30…49 × 60…99). */
export const PP76_SMALL_AT = { x: 44, y: 83 }; // число: клетка малой пирамиды
export const PP76_BIG_AT = { x: 46, y: 97 }; // число: клетка большой пирамиды
/** Сферы: буква пирамиды, имя типа малой и большой, каста жреца (education.md: PAP1 Солнце — 0, PAP2 Луна — 21, PAP3 Звёзды — 22,
 *  PAP4 Природа — 23, PAP5 Души — 24) 📖. */
export const PP76_SPHERES: readonly { letter: string; title: string; small: string; big: string; priest: number }[] = [
  { letter: 'a', title: 'Души', small: 'PyramidA1', big: 'Pyrama2', priest: CASTES.indexOf('JudasPriest5') },
  { letter: 'b', title: 'Природы', small: 'Pyramb1', big: 'Pyramb2', priest: CASTES.indexOf('JudasPriest4') },
  { letter: 'c', title: 'Солнца', small: 'Pyramc1', big: 'Pyramc2', priest: CASTES.indexOf('JudasPriest') },
  { letter: 'd', title: 'Луны', small: 'Pyramd1', big: 'Pyramd2', priest: CASTES.indexOf('JudasPriest2') },
  { letter: 'e', title: 'Звёзд', small: 'Pyrame1', big: 'Pyrame2', priest: CASTES.indexOf('JudasPriest3') },
];
const SUN = PP76_SPHERES[2]!, MOON = PP76_SPHERES[3]!;
const READY_STAGE = 2; // число: стадия картинки готовой постройки
export const PP76_HIGHPRIEST_XP = 1000; // число: HIGHPRIEST_MINXP selap — опыт кандидата церемонии (mana.md §5), подмостки сцены
const ONE_DAY = 86400; // число: SECONDS_PER_DAY — срок обучения в сцене «выпуск» сокращён до суток (подмостки; полный — 450 суток)

class Run {
  readonly s: GameState;
  readonly env: BuildEnv;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 76: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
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
  do(...cs: Command[]): void {
    const r = createRunner(this.s, this.env.play!, this.env.params, undefined, this.env.world);
    for (const c of [{ type: 'enterProvince', province: HOME } as Command, ...cs, { type: 'leaveProvince' } as Command]) r.send(c);
    const bad = r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
  }
  /** Пирамида типа `name` в клетке `at`: команда build; `ready` — достроена правкой полей. */
  pyramid(name: string, at: { x: number; y: number }, ready = true): Building {
    this.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf(name), ...at });
    const b = this.p.buildings.at(-1)!;
    if (ready) { b.underConstruction = 0; b.stage = READY_STAGE; b.needLeft = b.needLeft.map(() => 0); b.constructTicksLeft = 0; }
    return b;
  }
  /** «+» касты (assignWorkers count + 1 — как cVOBldMIB) — назначает экономика (cProvince::vslot60). */
  plus(b: Building, caste: number): void {
    this.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: b.index, caste, count: b.assignedMen[caste] + 1 });
  }
  /** Назначенные касты (или явно названные люди `only`) — внутрь (cProvince::EnterBuilding vslot35) — правка полей. */
  enter(b: Building, caste: number, only?: readonly Man[]): void {
    for (const m of this.p.men[TRIBE].singles) {
      if (m.caste !== caste || m.building || (only ? !only.includes(m) : m.workBuilding !== b.index)) continue;
      m.building = b.index; addToSlots(b, m.index); b.menInside++;
    }
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

const look = 'Смотреть: view=play, cmd=enterProvince:province=25 — щелчок по пирамиде: в MIB слева каста жреца её сферы, «+» назначает ' +
  'свободного жреца (cVOBldMIB::Notify 0x80e1f70 → cProvince::vslot60 → AssignMan), он идёт и входит.';
const tag = 'Этап 76, замечание 45.';

/** Пирамида (малая / большая) сферы и свободный жрец её сферы. */
function free(sp: (typeof PP76_SPHERES)[number], big: boolean): BuiltState {
  const name = big ? sp.big : sp.small, at = big ? PP76_BIG_AT : PP76_SMALL_AT;
  return {
    id: `pp76-${big ? 'big' : 'small'}-${sp.letter}`,
    title: `${big ? 'Большая' : 'Малая'} пирамида ${sp.title} (${name}) готова, рядом свободный жрец её сферы (замечание 45)`,
    description: `${tag} Новая партия, в 25 готовая ${name} в клетке (${at.x}, ${at.y}), «консольный» жрец касты ${sp.priest} без ` +
      `места работы. До правки этапа 76 «+» жреца ничего не делал (жрец в модели порта не был работником). ${look}`,
    build: (s, env) => { const r = new Run(s, env); r.pyramid(name, at); r.man(sp.priest); return r.done; },
  };
}

export const PP76_STATES: readonly BuiltState[] = [
  ...PP76_SPHERES.map(sp => free(sp, false)),
  ...PP76_SPHERES.map(sp => free(sp, true)),
  {
    id: 'pp76-small-c-inside',
    title: 'Малая пирамида Солнца: жрец был назначен «+» и внутри; после выхода из 25 и загрузки — внутри без работы (замечание 45)',
    description: `${tag} Как pp76-small-c, затем «+» жреца (assignWorkers), выход из 25 и вошёл (правка полей). Выход из провинции ` +
      'снимает жреца с работы (ChangeToEmuMode: vslot42 = 6 → UnassignMan) — AssignedMen[0] = 0, в пирамиде остаётся; место работы ' +
      'в файл не пишется (cMan_JudasPriest::vslot37) ✅ запись a-newgame этапа 76 (after.tsg). При входе в 25 жрец оказывается ' +
      `снаружи без работы и сам не возвращается ✅ сцена С6 (b-load). ${look}`,
    build: (s, env) => {
      const r = new Run(s, env), b = r.pyramid(SUN.small, PP76_SMALL_AT);
      const m = r.man(SUN.priest); r.plus(b, SUN.priest); r.enter(b, SUN.priest, [m]);
      return r.done;
    },
  },
  {
    id: 'pp76-small-c-foreign',
    title: 'Малая пирамида Солнца и жрец Луны — чужая сфера (замечание 45)',
    description: `${tag} Новая партия, в 25 готовая Pyramc1, свободный жрец Луны (каста 21). В MIB пирамиды — только каста жреца ` +
      'Солнца (класс +0xba); AssignMan пускает раба и мастера vslot20 = изучаемая каста (жрец Солнца) — жреца Луны не назначает ' +
      `(правый щелчок: идёт и входит — vslot11 = 1, но не назначен) 📖. ${look}`,
    build: (s, env) => { const r = new Run(s, env); r.pyramid(SUN.small, PP76_SMALL_AT); r.man(MOON.priest); return r.done; },
  },
  {
    id: 'pp76-small-c-site',
    title: 'Фундамент малой пирамиды Солнца (стройка) и жрец Солнца (замечание 45)',
    description: `${tag} Новая партия, в 25 стройка Pyramc1, свободный жрец Солнца. В MIB стройки — [строитель, —, раб], «+» жреца ` +
      'нет; правый щелчок: назначен (AssignMan смотрит vslot20 и на стройке), дошёл, вошёл и тут же вышел снятым с работы — остаться ' +
      `внутри стройки может только раб или строитель (FUN_081b4140) ✅ сцена С5 (a-newgame). ${look}`,
    build: (s, env) => { const r = new Run(s, env); r.pyramid(SUN.small, PP76_SMALL_AT, false); r.man(SUN.priest); return r.done; },
  },
  {
    id: 'pp76-small-c-educate',
    title: 'Малая пирамида Солнца учит жреца: раб внутри, осталось сутки (замечание 45)',
    description: `${tag} Новая партия, в 25 готовая Pyramc1, раб назначен и внутри, «учить 1» (educate); таймер обучения — сутки ` +
      '(подмостки; полный срок 450 суток). Через сутки Realm раб становится жрецом Солнца (Man_CloneAsCaste), и тот назначается ' +
      `пирамиде (School_EducationEmulation 0x81b8c60 → cProvince::vslot60); до правки этапа 76 — не назначался 📖. ${look}`,
    build: (s, env) => {
      const r = new Run(s, env), b = r.pyramid(SUN.small, PP76_SMALL_AT);
      r.man(SLAVE); r.plus(b, SLAVE); r.enter(b, SLAVE);
      r.do({ type: 'educate', tribe: TRIBE, province: HOME, building: b.index, caste: SUN.priest, count: 1 });
      b.school!.learnTimer = ONE_DAY;
      return r.done;
    },
  },
  {
    id: 'pp76-big-c-ceremony',
    title: 'Большая пирамида Солнца, свободный жрец Солнца с опытом 1000 — церемония после «+» (замечание 45)',
    description: `${tag} Новая партия, в 25 готовая Pyramc2, свободный жрец Солнца с опытом ${PP76_HIGHPRIEST_XP} (HIGHPRIEST_MINXP; ` +
      'подмостки — как tsgedit этапа 9), казна 450 драгоценностей. «+» жреца → дошёл и вошёл → кнопка Ceremony доступна ' +
      `(Pyramid_CanCeremony 0x81ba0d0) 📖 mana.md §5. ${look}`,
    build: (s, env) => {
      const r = new Run(s, env); r.pyramid(SUN.big, PP76_BIG_AT);
      r.man(SUN.priest).xp = PP76_HIGHPRIEST_XP;
      return r.done;
    },
  },
];
