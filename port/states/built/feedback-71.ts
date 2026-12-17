// Состояния каталога этапа 71, замечание 39 (stages/71-feedback-15/out/research-39.md): «юнитов „ювелир“ невозможно
// выделить». Новая партия, провинция 25 (своя на старте Prophecy). Люди — «консольные» (createManObject, как `man <каста> 0 1`
// эталона); ювелирная (Goldsmith1) ставится командой ядра «build» (проверка места по карте — нет карт, без проверки) и
// достраивается правкой полей, как консоль эталона `building goldsmith1` + Shift (готовая постройка). Модуль `states` — слой
// sim: знает только ядро.
import {
  addManToList, addToSlots, BUILDING_TYPES, CASTES, createManObject, createRunner, homeProvince, manIndexAllocator, readSave, saveGame, startNewGame,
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
/** Предметы на земле (замечание 39, второй заход): клетки — столбик, как в столице 25 сохранения человека save02 (120…121,
 *  232…250); предметы — те же номера, что там (26, 38, 19); счётчики кадра — разные. */
export const FB71_MITEM_AT: readonly (readonly [number, number])[] = [[120, 236], [120, 238], [121, 234]]; // число: клетки людей
export const FB71_MITEM_JEWELER_AT = { x: 118, y: 236 }; // число: клетка своего ювелира рядом
const FB71_MITEM_TYPES = [26, 38, 19]; // число: номера предметов (cMI_*) из save02 человека
const FB71_MITEM_FRAMES = [0, 7, 14]; // число: +0x210 — счётчик кадра предмета, своё значение сцены
const MITEM = 5, ITEMS_TRIBE = 9; // число: каста cMitemObj, «племя» предметов на земле
const PLACED = 3, ALIVE_BIT = 0x10000; // число: +0xfc «стоит на карте», бит «жив» tribeMask — как addMan (magic.ts)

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
    id: 'fb71-mitem',
    title: 'Предметы на земле у своего ювелира в 25 — «ювелиры, которые не мои» (замечание 39, второй заход)',
    description: `Новая партия, в 25 на клетках ${FB71_MITEM_AT.map(([x, y]) => `(${x}, ${y})`).join(', ')} — предметы на земле ` +
      '(cMitemObj: каста 5, «племя» 9, предмет внутри, счётчик кадра +0x210 = 0, 7, 14), рядом свой ювелир на ' +
      `(${FB71_MITEM_JEWELER_AT.x}, ${FB71_MITEM_JEWELER_AT.y}). До правки порт рисовал предмет фигуркой человека ` +
      '(magicitem_stand.spn) — человек видел «ювелиров», которых не выделить; у оригинала — подставка mipic.sp0 и вращающийся ' +
      'предмет mitem.sp0 (cMitemObj::vslot46). ' + look,
    build: (s, env) => {
      const r = new Run(s, env), j = r.man(FB71_JEWELER);
      Object.assign(j, { x: FB71_MITEM_JEWELER_AT.x, y: FB71_MITEM_JEWELER_AT.y, voidPosReason: PLACED, unk1a0: ((1 << TRIBE) | ALIVE_BIT) >>> 0 });
      const idx = manIndexAllocator(r.s.save);
      FB71_MITEM_AT.forEach(([x, y], k) => {
        const o = createManObject(MITEM, ITEMS_TRIBE, idx(), r.s.save.game.tribes[TRIBE].unkRect, env!.params, r.s.rng.main);
        Object.assign(o, { x, y, voidPosReason: PLACED, unk1a0: ((1 << ITEMS_TRIBE) | ALIVE_BIT) >>> 0 });
        o.mitem = { unk: FB71_MITEM_FRAMES[k]!, item: { type: FB71_MITEM_TYPES[k]!, flag: 0, handle: 0 } };
        addManToList(r.p.men[ITEMS_TRIBE], o);
      });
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

// ---------------------------------------------------------------- критерий 3, пачка S: вид заклинаний с одним спрайтом
// (stages/71-feedback-15/out/spells.md, строки 1–3, 6, 7, 12, 15, 17–19, 31, 32; magic-view.ts — sun1Sprites…vampireSprites).
// По состоянию на каждое исправленное заклинание: жрец (верховный — для кнопок 5–6) или вампир игрока на (118, 240), враги —
// мечники племени 1 на клетках боя B2 (126, 241), (126, 243), (127, 243), мана 2000. Что колдовать — в описании; приказ адресом
// лаборатории — tests/feedback-71-spells-s-lab.test.ts и out/how-to-run.md этапа.
const SPHERE_OF = { Sun: 0, Moon: 1, Stars: 2, Nature: 3 } as const; // число: сферы Man.sphere
/** Вампир игрока (каста Vampire / BigVampire, Daemon Touch — заклинание касты, spells.ts CASTE_SPELL) у врагов. */
const VAMP_REASON = 3, VAMP_ALIVE = 0x10000, VAMP_DIR = 2; // число: +0xfc «стоит на карте», бит «жив», вправо — как addMan (magic.ts)
const vampireVsFoes = (st: GameState, env: BuildEnv | undefined, name: string): GameState => {
  const s = priestsVsFoes(st, env, []); // своих (и рабов — прототипа addMan) уже нет: человек — createManObject ядра, как Run.man
  const p = homeProvince(s.save);
  const m = createManObject(CASTES.indexOf(name), TRIBE, manIndexAllocator(s.save)(), s.save.game.tribes[TRIBE].unkRect, env!.params, s.rng.main);
  Object.assign(m, { x: MAGIC_AT.priest.x, y: MAGIC_AT.priest.y, dir: VAMP_DIR, voidPosReason: VAMP_REASON, unk1a0: ((1 << TRIBE) | VAMP_ALIVE) >>> 0 });
  addManToList(p.men[TRIBE], m);
  return s;
};
const lookS = (what: string) => `Смотреть: вид magic (modules=combat=original,magic=original, cmd=enterProvince:province=25), ${what}`;
const sStates: readonly [string, string, keyof typeof SPHERE_OF | 'Vampire' | 'BigVampire', boolean, string][] = [
  ['sun1', 'Sun1 Sacred Fire', 'Sun', false, 'кнопка 1 по врагу (126, 241): шар летит от жреца к врагу — фазы 2–3, клетка под шаром (vslot9 0x825c5b0).'],
  ['sun2', 'Sun2 Arms of the Father', 'Sun', false, 'кнопка 2 (сразу): огни у жреца — кадры входа (фаза 2: +16), цикла (фаза 3: % 15), выхода (фаза 4: +61), vslot9 0x825d490.'],
  ['sun3', 'Sun3 Daemon Ball', 'Sun', false, 'кнопка 3 в клетку врага (126, 241): шар — только фаза 2, клетка под шаром (vslot9 0x825e780).'],
  ['sun6', 'Sun6 Ring of Flame', 'Sun', true, 'кнопка 6 в клетку врага (126, 241): пламя в ЦЕЛИ (+15 px вниз), фаза 3 (vslot9 0x8261280); до этапа 71 — у жреца.'],
  ['moon1', 'Moon1 Anger of the Moon', 'Moon', false, 'кнопка 1 по врагу: луна падает на цель, картинка на 15 px выше, ключ; клетка — под целью (vslot9 0x8262120).'],
  ['moon6', 'Moon6 Grey Death', 'Moon', true, 'кнопка 6 (сразу): каменные воины рядом; сам объект не рисует ничего (vslot9 0x82668c0 пуст); до этапа 71 — анимация у жреца.'],
  ['stars3', 'Stars3 Night Vortex', 'Stars', false, 'кнопка 3 в клетку врага: вихрь (два спрайта, фаза 2), клетка под вихрем (vslot9 0x8268cc0).'],
  ['stars5', 'Stars5 Eyes of the Snake', 'Stars', true, 'кнопка 5 в клетку врага (126, 241): глаза в ЦЕЛИ, фазы 2–3 (vslot9 0x826b580); до этапа 71 — у жреца.'],
  ['stars6', 'Stars6 Black Death', 'Stars', true, 'кнопка 6 (сразу): тени рядом; объект не рисует ничего (vslot9 0x826c320 пуст); до этапа 71 — вечная вспышка у жреца.'],
  ['nature1', 'Nature1 Winged Eye', 'Nature', false, 'кнопка 1 в клетку (126, 241): глаз летит по 4 px, кадр — направление + взмах (vslot9 0x826c8e0); до этапа 71 — стоял в точке приказа.'],
  ['vampire1', 'Vampire1 Daemon Touch', 'Vampire', false, 'вампир игрока, заклинание касты по врагу: только фаза 3, в точке цели (vslot9 0x825abd0); до этапа 71 — ещё кадр у вампира.'],
  ['vampire2', 'Vampire2 Advanced Daemon Touch', 'BigVampire', false, 'король вампиров игрока, заклинание касты по врагу: только фаза 3 (vslot9 0x825b8b0).'],
];
export const FB71_SPELLS_S_STATES: readonly BuiltState[] = sStates.map(([id, name, who, high, what]) => ({
  id: `magic-s-${id}`,
  title: `магия: ${name} — вид по vslot9 оригинала (этап 71, пачка S)`,
  description: `В провинции 25 свои люди убраны; ${who === 'Vampire' || who === 'BigVampire' ? `${who} игрока` : `${high ? 'верховный ' : ''}жрец ${who}`} ` +
    'на (118, 240), враги — мечники племени 1 на (126, 241), (126, 243), (127, 243); мана 2000. ' + lookS(what),
  build: (st: GameState, env?: BuildEnv) => (who === 'Vampire' || who === 'BigVampire' ? vampireVsFoes(st, env, who)
    : priestsVsFoes(st, env, [{ sphere: SPHERE_OF[who], at: MAGIC_AT.priest, high }])),
}));
