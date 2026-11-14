// Швы симуляции: интерфейсы модулей аспектов, их заглушки и набор модулей («какие настоящие, какие заглушки»).
// Модули общаются только через типы ядра: GameState, Command, GameEvent, Params, RngState. Друг друга не знают.
// Когда и в каком порядке такт зовёт модули — step.ts (порядок оригинала, time.md §3). Описание — stages/5-core/out/seams.md.

import type { Command, GameEvent } from './command.ts';
import type { Params } from './params/index.ts';
import type { RngState } from './random.ts';
import type { GameState } from './state.ts';
import type { EmpireAI, Man } from './save/index.ts';
import type { ProvinceTerrain } from './placemen.ts';
import { stoppedClock, manualClock, type Clock } from './clock.ts';

/** Что такт даёт модулю на вызов. */
export interface SimContext {
  readonly params: Params;
  /** RandomServer (state.rng.main) — единственный ГСЧ правил игры. */
  readonly rng: RngState;
  /** Событие для вида/звука/журнала. */
  emit(e: GameEvent): void;
  /** Исполнить команду тем же путём, что команду игрока (ИИ, миссии, скрипты). */
  dispatch(c: Command): void;
  /** Статические данные карты провинции (клетки и флаги, placemen.ts); нет — правила, которым нужна карта, пропускаются. */
  readonly terrain?: (province: number) => ProvinceTerrain | null;
  /** Шаг к цели настоящим поиском пути (шов модуля боя CombatModule.stepToward, этап 8) — для модулей, которые водят
   *  людей сами (экономика: носильщики, походы работников). Нет — свой жадный шаг. */
  readonly stepToward?: (s: GameState, province: number, man: Man, goal: StepGoal) => number | null;
  /** Человек исполняет приказ модуля боя (идёт по приказу игрока, ещё не встал в простой) — другие модули его не водят
   *  (шов CombatModule.ordered, этап 8). Нет — никто не занят. */
  readonly manOrdered?: (man: Man) => boolean;
  /** Описание племени data/descr/tribe/tribe%d.dsc (27 чисел по порядку TRIBE_FIELDS загрузчика этапа 2: цены мира/союза,
   *  армия, рост…); нет файла — null (правила, которым оно нужно, отвечают «нет»). Этап 10. */
  readonly tribeDescr?: (tribe: number) => TribeDescr | null;
}

/** Числа tribe%d.dsc по порядку файла (@loaders/formats/dsc.ts TRIBE_FIELDS): [25] — мир за провинцию, [26] — союз. */
export type TribeDescr = readonly number[];

/** Цель шага: клетка людей или здание (хэндл Building.index). */
export type StepGoal = { x: number; y: number } | { building: number };
/** Ответ stepToward «стоять в этом кадре» (ждёт путь, поворачивается, упёрся). Направление 0…7 — шагнуть; −1 — дошёл
 *  (точка); null — шов не может (нет карты). */
export const STEP_WAIT = -2; // число: код ответа шва (не направление 0…7 и не −1)

/** Статические данные мира для такта (не состояние: из файлов игры). Даёт приложение (app/terrain.ts). */
export interface World {
  terrain(province: number): ProvinceTerrain | null;
  /** tribe%d.dsc (SimContext.tribeDescr); нет — null. */
  tribeDescr?(tribe: number): TribeDescr | null;
}

/** Общее у модулей симуляции. Модуль меняет переданное состояние на месте (такт работает на копии — step()). */
export interface SimModule {
  /** Имя реализации: 'stub', 'original', … */
  readonly impl: string;
  /** Исполнить команду, если она его; вернуть true — исполнена. Ни один модуль не взял — событие unhandled. */
  command?(s: GameState, c: Command, ctx: SimContext): boolean;
}

/** Экономика провинций (этап 7): проход по провинциям после суток — FUN_081faba0: cProvince::Emulate
 *  (производство за игровые секунды), EatHealBirth (FUN_081db7e0), третий проход ❓. */
export interface EconomyModule extends SimModule {
  provincesPass(s: GameState, ctx: SimContext): void;
  /** Вход в провинцию (часть cProvince::vslot1 0x81c81d0 до realMode = 1): наместник, Emulate и EatHealBirth за сегодня —
   *  раньше маны ИИ и расстановки людей (FUN_081ca040). Нет — ничего. */
  provinceEnter?(s: GameState, province: number, ctx: SimContext): void;
  /** Кадр открытой провинции: здания (FUN_0813c1b0 — стадия шахты, носильщики) и походы работников; первым в cProvince::Do
   *  (здания — до людей FUN_08147c40). Нет — ничего. */
  provinceFrame?(s: GameState, province: number, ctx: SimContext): void;
  /** Выход из провинции (часть cProvince::vslot2 0x81c9110): снесённые постройки (+0xb9) выселяются и удаляются из списка
   *  (Building_EvictMen 0x81b8a00, FUN_0813bd40), затем наместник Governor_Run ✅ e7-demolish. Нет — ничего. */
  provinceLeave?(s: GameState, province: number, ctx: SimContext): void;
  /** Состояние принято прогоном (createRunner — загрузка, новая партия): поля, которые конструкторы-из-потока оригинала
   *  берут из selap.txt, а не из файла (вместимость складов +0xae — Store1_InitCommon 0x82dc480 ✅ B2). Нет — ничего. */
  loaded?(s: GameState, params: Params): void;
}

/** Realm (этап 10): отряды на дорогах, города, дороги, отношения племён. */
export interface RealmModule extends SimModule {
  /** Отряды cRealmUnit получают N суток разом, до суточного цикла (FUN_082cd2a0 в FUN_081f97e0). */
  unitsAdvance(s: GameState, days: number, ctx: SimContext): void;
  /** Суточные дела Realm (FUN_081f94a0 после миссий и ИИ): перекрёстки/города, дороги, перебежки провинций. */
  day(s: GameState, ctx: SimContext): void;
  /** Выход из провинции, после отпирания/запирания таймера и до проверки исхода (FUN_081fa470 → FUN_081fa220): люди в
   *  постройках-выходах (RoadStone_N/S/W/E, Tent) уходят отрядом Realm. Нет — ничего. Этап 10. */
  provinceLeave?(s: GameState, province: number, ctx: SimContext): void;
}

/** Бой и люди в провинции (этап 8): тактика за кадр провинции (cProvince::Do: люди, постройки, снаряды). */
export interface CombatModule extends SimModule {
  provinceFrame(s: GameState, province: number, ctx: SimContext): void;
  /** Шаг к цели настоящим путём для чужого модуля (SimContext.stepToward): см. StepGoal, STEP_WAIT. Нет — нет шва. */
  stepToward?(s: GameState, province: number, man: Man, goal: StepGoal, ctx: SimContext): number | null;
  /** Человек занят приказом боя (SimContext.manOrdered). */
  ordered?(man: Man): boolean;
}

/** Магия (этап 9): заклинания (команда cast) и их действие в кадре провинции. */
export interface MagicModule extends SimModule {
  provinceFrame(s: GameState, province: number, ctx: SimContext): void;
  /** Проход провинций после суток Realm, ДО economy.provincesPass (FUN_081faba0 → cProvince::Emulate → Building_Emulate →
   *  vslot14 cPyramidBuilding::Tick 0x81b9ba0: мана пирамид и выдача жертв). Модуль читает Province.lastEmulateDay раньше,
   *  чем экономика его сдвинет; `days` — сколько суток прошло в этом кадре Realm. Нет — ничего. Этап 9. */
  provincesPass?(s: GameState, days: number, ctx: SimContext): void;
}

/** Что видит ИИ племени. `state` — только чтение; своё — память `memory` (в оригинале cEmpireAI, пишется в .tsg). */
export interface AiObservation {
  readonly tribe: number;
  readonly state: Readonly<GameState>;
  /** Память ИИ этого племени (state.save.game.empireAI[tribe]); менять можно только её. */
  readonly memory: EmpireAI | null;
}

/** ИИ (этап 11). Решает за племя и отдаёт ТЕ ЖЕ команды, что игрок (стройка, работы, обучение, походы, дипломатия,
 *  заклинания…) — поэтому возможна реализация, которая сама ведёт провинции и ресурсы. Оригинальный ИИ
 *  («армия числом», cEmpireAI) — одна из реализаций: его автомат живёт в memory и меняет мир командами. */
export interface AiModule extends SimModule {
  /** Раз в сутки за каждое племя 0…7, кроме игрока (FUN_081f94a0 → FUN_0815af50). Команды исполняются сразу. */
  think(obs: AiObservation, ctx: SimContext): readonly Command[];
  /** ИИ боя в кадре провинции (cBattleAI::Process из cProvince::Do), если реализация его ведёт. */
  provinceFrame?(s: GameState, province: number, ctx: SimContext): void;
}

/** Миссии Prophecy (этап 12): сценарий и обработчик миссий (iScenario/iMissionHandler). */
export interface MissionsModule extends SimModule {
  /** Сутки сценария — первым делом в FUN_081f94a0 (vslot +0x10 объекта сценария realm+0x1f394). */
  day(s: GameState, ctx: SimContext): void;
  /** После прохода провинций — FUN_081fa6a0 (❓ события сценария со случайностью). */
  afterDays(s: GameState, ctx: SimContext): void;
  /** Каждый кадр Realm и при выходе из провинции — FUN_081fa4f0: победа/поражение или null. */
  check(s: GameState, ctx: SimContext): 'won' | 'lost' | null;
}

/** Звук (поздний этап): слушает события такта. Платформа (WebAudio) — за швом. */
export interface SoundModule {
  readonly impl: string;
  play(events: readonly GameEvent[], s: Readonly<GameState>): void;
}

/** Все швы: аспекты симуляции + звук + часы. */
export interface ModuleSet {
  economy: EconomyModule;
  combat: CombatModule;
  magic: MagicModule;
  realm: RealmModule;
  ai: AiModule;
  missions: MissionsModule;
  sound: SoundModule;
  clock: Clock;
}

export type Aspect = keyof ModuleSet;
export const SIM_ASPECTS = ['economy', 'combat', 'magic', 'realm', 'ai', 'missions'] as const;
export const ASPECTS: readonly Aspect[] = [...SIM_ASPECTS, 'sound', 'clock'];
/** Какой этап заменяет заглушку (sprints/sprint-3.md). */
export const ASPECT_STAGE: Readonly<Record<Aspect, string>> = {
  economy: '7-economy', combat: '8-combat', magic: '9-magic', realm: '10-realm', ai: '11-ai',
  missions: '12-missions', sound: 'звук — поздний этап (вне спринта 3)', clock: '5-core (real — src/platform/clock.ts)',
};

// ------------------------------------------------------------------ заглушки

const nothing = (): void => {};

/** Заглушки: ничего не делают и команд не берут; ИИ ничего не решает; миссии без исхода; звук немой; часы стоят. */
export const STUBS: { readonly [A in Aspect]: () => ModuleSet[A] } = {
  economy: () => ({ impl: 'stub', provincesPass: nothing }),
  combat: () => ({ impl: 'stub', provinceFrame: nothing }),
  magic: () => ({ impl: 'stub', provinceFrame: nothing }),
  realm: () => ({ impl: 'stub', unitsAdvance: nothing, day: nothing }),
  ai: () => ({ impl: 'stub', think: () => [] }),
  missions: () => ({ impl: 'stub', day: nothing, afterDays: nothing, check: () => null }),
  sound: () => ({ impl: 'mute', play: nothing }),
  clock: () => stoppedClock(),
};

// ------------------------------------------------------------------ набор модулей

/** Реализации по аспекту и имени. Ядро знает только заглушки; настоящие модули добавляет приложение (лаборатория). */
export type ModuleRegistry = { [A in Aspect]?: Readonly<Record<string, () => ModuleSet[A]>> };

/** Заглушки ядра под своими именами + управляемые часы. */
export const CORE_REGISTRY: ModuleRegistry = {
  economy: { stub: STUBS.economy }, combat: { stub: STUBS.combat }, magic: { stub: STUBS.magic },
  realm: { stub: STUBS.realm }, ai: { stub: STUBS.ai }, missions: { stub: STUBS.missions },
  sound: { mute: STUBS.sound, stub: STUBS.sound },
  clock: { stopped: STUBS.clock, stub: STUBS.clock, manual: () => manualClock() },
};

/** Описание набора: аспект → имя реализации. Строка `economy=stub,ai=original` — часть адреса лаборатории. */
export type ModuleSpec = { [A in Aspect]?: string };

export function parseModuleSpec(text: string): ModuleSpec {
  const spec: Record<string, string> = {};
  for (const part of text.split(',').map(p => p.trim()).filter(Boolean)) {
    const m = /^([a-z]+)=([A-Za-z0-9_-]+)$/.exec(part);
    if (!m) throw new Error(`набор модулей: не понял «${part}» (нужно аспект=реализация)`);
    if (!(ASPECTS as readonly string[]).includes(m[1])) throw new Error(`набор модулей: нет аспекта «${m[1]}» (${ASPECTS.join(', ')})`);
    spec[m[1]] = m[2];
  }
  return spec as ModuleSpec;
}

/** Канонический вид: все аспекты по порядку ASPECTS. */
export function formatModuleSpec(spec: ModuleSpec): string {
  return ASPECTS.filter(a => spec[a]).map(a => `${a}=${spec[a]}`).join(',');
}

/** Собрать набор: чего нет в описании — заглушка ядра. Неизвестная реализация — ошибка со списком доступных. */
export function resolveModules(spec: ModuleSpec | string = {}, registry: ModuleRegistry = {}): ModuleSet {
  const sp = typeof spec === 'string' ? parseModuleSpec(spec) : spec;
  const out: Partial<Record<Aspect, unknown>> = {};
  for (const a of ASPECTS) {
    const name = sp[a];
    if (!name) { out[a] = STUBS[a](); continue; }
    const impls: Record<string, () => unknown> = { ...CORE_REGISTRY[a], ...registry[a] };
    const make = impls[name];
    if (!make) throw new Error(`набор модулей: у «${a}» нет реализации «${name}» (есть: ${Object.keys(impls).join(', ')})`);
    out[a] = make();
  }
  return out as ModuleSet;
}

/** Описание собранного набора (по полю impl). */
export function describeModules(m: ModuleSet): ModuleSpec {
  return Object.fromEntries(ASPECTS.map(a => [a, m[a].impl])) as ModuleSpec;
}
