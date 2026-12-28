// Предупреждения cWarningMsg в полосе сообщений провинции (этап 24, кусок Б): когда и что попадает в полосу. Чистый код.
// Полоса — app/msgbar.ts. Таблица всех вызовов cWarningMsg оригинала (сделано / нет и почему) — stages/24-ui-tails/out/scenarios.md.
//
// Источники (все — в DAT_084c9134, полосу открытой провинции):
//   1. Подсказки обучения provmsg_1…6 (FUN_081c7540 из начала cProvince::Do 0x81da420): кампания (gameInfo.scenarioId = 0),
//      провинция 0x19, в ней нет чужих (cProvince::vslot43 = +0x40e7c hostilesPresent). Счётчик DAT_0865a664 (кадры такой
//      провинции; −1 — выключен) и флаги DAT_0865a668…6d — глобальные, не в сохранении: «Single Player» (cApplication::Start
//      case 1) ставит 0 и флаги 1 на всю партию; после неё и при загрузке из главного меню (case 4) — −1.
//   2. События такта ядра: отказ места (buildRefused — FUN_081e0510, warning_bldplace_*), нет маны (warning — cMan.c,
//      warning_castmana), подбор предмета (itemWarning — FUN_080a0c60/080a8120/080a81f0), нет рабов для обучения
//      (warning — FUN_081b92d0, warning_noslaveedu).
//   3. Наместник (FUN_081d86d0, «Province_GovernorWarning»): при каждом AssignMan/UnassignMan в открытой провинции (vslot54 —
//      +0x400fb realMode), пока наместник не раздаёт сам (+0x40f49) — по изменению назначений людей за кадр (governorChanges).

import type { Building, Man, Province } from '../core/index.ts';
import { BUILDING_TYPES } from '../core/index.ts';
import { alive, C, isWorker, roomOf } from '../economy/index.ts';
import type { Params } from '../core/index.ts';
import type { GameEvent } from '../core/index.ts';
import { WARNING_DURATION } from './msgbar.ts';
import { insideCountOf } from '../core/index.ts';

// ---------------------------------------------------------------- 1. обучение (FUN_081c7540)

export interface Tutor {
  /** DAT_0865a664: кадр обучения; −1 — выключено. */
  counter: number;
  /** DAT_0865a668…6d: подсказка ещё нужна (сброс — игрок уже сделал это). */
  flags: boolean[];
}
const FLAGS = 6; // число: DAT_0865a668…6d — шесть байтов (цикл bVar8 < 6, cApplication.c / cProvince.c)
export const tutorOff = (): Tutor => ({ counter: -1, flags: new Array<boolean>(FLAGS).fill(true) });
export const tutorNew = (): Tutor => ({ counter: 0, flags: new Array<boolean>(FLAGS).fill(true) });

/** Провинция подсказок: FUN_081ca000(провинция) == 0x19 (cProvince::Do). */
export const TUTOR_PROVINCE = 0x19; // число: cProvince.c:29521 — номер провинции 25
/** Кадр счётчика → подсказка: флаг, ключ, срок (FUN_081c7540; на 10000 счётчик −1, затем +1 — снова 0). */
const TUTOR_STEPS: readonly { at: number; flag: number; key: string; duration: number }[] = [
  { at: 300, flag: 0, key: 'provmsg_1', duration: 6000 }, // число: FUN_081c7540 iVar3 == 300, байт +4, 6000
  { at: 900, flag: 1, key: 'provmsg_2', duration: 6000 }, // число: 900, байт +5, 6000
  { at: 0x5dc, flag: 2, key: 'provmsg_3', duration: 6000 }, // число: 0x5dc, байт +6, 6000
  { at: 0x834, flag: 3, key: 'provmsg_4', duration: 6000 }, // число: 0x834, байт +7, 6000
  { at: 0xa8c, flag: 4, key: 'provmsg_5', duration: 6000 }, // число: 0xa8c, байт +8, 6000
  { at: 0xce4, flag: 4, key: 'provmsg_5', duration: 12000 }, // число: 0xce4, байт +8, 12000
  { at: 0x1194, flag: 5, key: 'provmsg_6', duration: 24000 }, // число: 0x1194, байт +9, 24000
];
/** Срок подсказки по ключу (первый из таблицы; provmsg_5 второй раз — 12000) — для лаборатории. */
export const TUTOR_DURATIONS: Readonly<Record<string, number>> = Object.fromEntries([...TUTOR_STEPS].reverse().map(x => [x.key, x.duration]));
const TUTOR_WRAP = 10000; // число: FUN_081c7540 — iVar3 == 10000 → −1

/** Шаг подсказок в кадре провинции (cProvince::Do): где ходит счётчик — см. tutorActive. */
export function tutorStep(t: Tutor): { tutor: Tutor; post: { key: string; duration: number } | null } {
  if (t.counter < 0) return { tutor: t, post: null };
  const s = TUTOR_STEPS.find(x => x.at === t.counter);
  const post = s && t.flags[s.flag] ? { key: s.key, duration: s.duration } : null;
  return { tutor: { ...t, counter: t.counter === TUTOR_WRAP ? 0 : t.counter + 1 }, post };
}

/** Условие шага (cProvince::Do 0x81da420): gameInfo.scenarioId = 0, провинция 0x19, нет чужих (vslot43 +0x40e7c). */
export const tutorActive = (scenarioId: number, province: number, hostiles: boolean): boolean =>
  scenarioId === 0 && province === TUTOR_PROVINCE && !hostiles;

/** Что сбрасывает флаги (игрок уже сделал то, о чём подсказка). */
export type TutorDone =
  | { kind: 'assigned'; btype: number }   // cProvince::vslot60 0x81d4140 — AssignMan удался: тип 0/7/0xb/0x15/0x16 → +4, 3/0x11 → +5
  | { kind: 'info' }                      // FUN_0807b7e0 (Province Info): DAT_0865a66a = 0
  | { kind: 'placed'; btype: number }     // FUN_081e0510 case 5: лагерь (0x34) → +9, иначе → +7
  | { kind: 'exit' };                     // выход из провинции (0x80bb590): DAT_0865a66c = 0
const FOOD_TYPES = new Set([0, 7, 0xb, 0x15, 0x16]); // число: cProvince.c:25389 — Farm1, Boathouse, Ranch, Farm2, Farm3
const RAW_TYPES = new Set([3, 0x11]); // число: cProvince.c:25395 — Quarry, Hut
const CAMP_TYPE = 0x34; // число: cProvince.c:33576 — Tent (Caravan Camp)

export function tutorDone(t: Tutor, d: TutorDone): Tutor {
  const off = (i: number) => ({ ...t, flags: t.flags.map((f, k) => k === i ? false : f) });
  switch (d.kind) {
    case 'assigned': return FOOD_TYPES.has(d.btype) ? off(0) : RAW_TYPES.has(d.btype) ? off(1) : t;
    case 'info': return off(2); // число: байт +6
    case 'placed': return off(d.btype === CAMP_TYPE ? 5 : 3); // число: байты +9 / +7
    case 'exit': return off(4); // число: байт +8
  }
}

// ---------------------------------------------------------------- 2. события такта

/** Ключи строк предупреждений из событий ядра (только открытая провинция `province`; события игрока). */
const ITEM_KEYS: Readonly<Record<string, string>> = {
  animal: 'warning_animalmitem', harmless: 'warning_harmlessmitem', noPlace: 'warning_nomitemplace',
  notAllowed: 'warning_notallowedmitem', oneType: 'warning_mitemonetype',
};
/** Предупреждения ядра с ключом строки (событие warning с текстом-ключом): что попадает в полосу. */
export const WARNING_KEYS: ReadonlySet<string> = new Set(['warning_castmana', 'warning_noslaveedu']);

/** Ключ строки для полосы по событию (null — не предупреждение полосы). */
export function warningOfEvent(e: GameEvent, province: number, player = 0): string | null {
  const x = e as GameEvent & { province?: number; warning?: string; text?: string; from?: number };
  switch (e.type as string) {
    // cProvince::Do 0x81da420 (шаг капитуляции): у игрока нет бойцов — cWarningMsg warning_playersurrenders, затем
    // FUN_081d6340 (переход людей); враг сдаётся без предупреждения (combat/battle.ts surrenderFrame — событие surrender)
    case 'surrender': return x.province === province && x.from === player ? 'warning_playersurrenders' : null;
    case 'buildRefused': return x.province === province && x.warning ? x.warning : null;
    case 'itemWarning': return x.province === province ? ITEM_KEYS[x.warning ?? ''] ?? null : null;
    case 'warning': return x.text === GROUP_NOT_ALL ? 'warning_group_manypeople' : x.text && WARNING_KEYS.has(x.text) ? x.text : null; // GROUP — племя в событии нет ❓
    default: return null;
  }
}

export const warningDuration = (): number => WARNING_DURATION;

/** Текст события warning модуля боя при GROUP, где не все вступили (combat/orders.ts) → строка cWarningMsg FUN_081c4f40. */
export const GROUP_NOT_ALL = 'cSelectedMen::Group: not everyone joined the team';

// ---------------------------------------------------------------- 2а. команды игрока (условие — до исполнения, по состоянию)

/** cVOBldMIB::Notify 0x80e1f70, кнопка «+» касты (0xc7 + 2k): ищет живого человека игрока этой касты (+0xb3), не работника
 *  или без работы (vslot59/vslot58 = 0) и не внутри постройки (+0xe9 = 0) — нашёл: труба 0x1d (назначить); нет —
 *  warning_noman2assign. Порт: одиночки игрока ❓ (обход отрядов перед ними — FUN_080e1f70 ранее — не разобран). */
export function noManToAssign(p: Province, tribe: number, caste: number): boolean {
  const l = p.men[tribe]; // cVOBldMIB::Notify: командиры (+0x40b98), затем не-командиры (+0x40bb0) — этап 47
  return ![...(l?.groups.map(g => g.leader) ?? []), ...(l?.singles ?? [])]
    .some(m => alive(m) && m.casteField === caste && (!isWorker(m) || !m.workBuilding) && !m.building);
}

/** FUN_081c0d60 (приказ выделенным «в постройку», труба FUN_081de5d0): мест (+0xaa) меньше, чем людей внутри (+0x90/+0x94) и
 *  посланных (кроме тех, кто уже здесь) — у игрока warning_manytobld. Посланные — выделенные, не внутри этой постройки ❓
 *  (пропуск «уже идёт сюда» — по цели приказа, полей нет). */
export function tooManyToBuilding(p: Province, b: Building, men: readonly Man[], params: Params): boolean {
  const sent = men.filter(m => m.building !== b.index).length;
  return roomOf(b.type, params) < insideCountOf(b) + sent;
}

// ---------------------------------------------------------------- 3. наместник (FUN_081d86d0)

/** Глобальные FUN_081d86d0: _DAT_084ca124 — кадр последнего предупреждения, _DAT_084ca12c — кадр последнего обхода,
 *  DAT_084ca128 — итог обхода (0 — нет живого наместника или дворца, 1 — есть, 2 — дворец улучшен до Education Centre). */
export interface GovWarn { lastWarn: number; lastScan: number; scan: 0 | 1 | 2 } // число: итог обхода DAT_084ca128
export const govWarnIdle = (): GovWarn => ({ lastWarn: -GOV_PERIOD - 1, lastScan: -GOV_PERIOD - 1, scan: 0 });
const GOV_PERIOD = 100; // число: FUN_081d86d0 — VM_GetFrameCounter() − … < 100 / > 100

const T_ARMOURER = BUILDING_TYPES.indexOf('Armourer');
const T_PALACE = BUILDING_TYPES.indexOf('Bossbld');
/** Классы cSchoolBuilding (vslot24 0x81bd270 — «школа»): школы, казармы, пирамиды, звериные, дворец 📖 (таблицы vtable). */
const SCHOOL_CLASS: ReadonlySet<number> = new Set(['School1', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3', 'Barrack1',
  'Barrackb1', 'Barrackb2', 'Barrackb3', 'Barracka1', 'Barracka2', 'PyramidA1', 'Pyrama2', 'Pyramb1', 'Pyramb2', 'Pyramc1', 'Pyramc2',
  'Pyramd1', 'Pyramd2', 'Pyrame1', 'Pyrame2', 'Jaguarlair', 'Lamal', 'Bossbld'].map(n => BUILDING_TYPES.indexOf(n)));
/** cAnimalBuilding::vslot25 0x81bc960 — звериные (Jaguarlair, Lamal). */
const ANIMAL_CLASS: ReadonlySet<number> = new Set(['Jaguarlair', 'Lamal'].map(n => BUILDING_TYPES.indexOf(n)));
/** cMan vslot42 = 6 или 7 — не предупреждать: жрецы JudasPriest* (6), BigVampire/Vampire (6), ChPriest (7). Касты порта —
 *  жрецы JudasPriest*; остальные не работники (сюда не попадают). */
const NO_WARN_CASTES: ReadonlySet<number> = new Set([C.JudasPriest, C.JudasPriest2, C.JudasPriest3, C.JudasPriest4, C.JudasPriest5]);

/** Обход FUN_081d86d0 (раз в 100 кадров): живой одиночка-наместник владельца (+0xb3 = 7, HP > 0, не умирает/призрак) —
 *  тогда по дворцам (тип 0x26): улучшен (vslot26) — 2, иначе 1 (2 не понижается). */
export function governorScan(p: Province): 0 | 1 | 2 { // число: итог обхода DAT_084ca128
  const gov = (p.men[p.owner]?.singles ?? []).some(m => m.casteField === C.Governor && alive(m));
  if (!gov) return 0;
  let r: 0 | 1 | 2 = 0; // число: итог обхода DAT_084ca128
  for (const b of p.buildings) if (b.type === T_PALACE) r = b.upgraded ? 2 : r === 2 ? 2 : 1; // число: FUN_081d86d0 — 2 «Education Centre» не понижается
  return r;
}

/** FUN_081d86d0(провинция, человек, здание) в кадре `frame`: ключ предупреждения или null; новое состояние глобальных. */
export function governorWarning(g: GovWarn, frame: number, p: Province, m: Man, b: Building): { g: GovWarn; key: string | null } {
  if (NO_WARN_CASTES.has(m.casteField)) return { g, key: null }; // vslot42 6/7
  if (frame - g.lastWarn < GOV_PERIOD) return { g, key: null };
  let st = g;
  if (frame - g.lastScan > GOV_PERIOD) st = { ...st, lastScan: frame, scan: governorScan(p) };
  if (!st.scan || !isWorker(m)) return { g: st, key: null };
  if (!SCHOOL_CLASS.has(b.type)) {
    if (b.type === T_ARMOURER) return { g: st, key: null };
    return { g: { ...st, lastWarn: frame }, key: 'warning_governor1' };
  }
  if (ANIMAL_CLASS.has(b.type) || st.scan !== 2) return { g: st, key: null }; // число: DAT_084ca128 != 2
  return { g: { ...st, lastWarn: frame }, key: 'warning_governor2' };
}

/** Назначения людей открытой провинции (Man.index → workBuilding) — до и после кадра; изменения — вызовы AssignMan/UnassignMan
 *  (у снятого — прежнее здание). Порядок — список одиночек. Наместник сам раздаёт только в Realm (провинция закрыта). */
export function workSnapshot(p: Province, tribe: number): Map<number, number> {
  const r = new Map<number, number>();
  for (const m of p.men[tribe]?.singles ?? []) if (isWorker(m)) r.set(m.index, m.workBuilding ?? 0);
  return r;
}

export interface WorkChange { man: Man; building: Building; assigned: boolean }
export function workChanges(before: Map<number, number>, p: Province, tribe: number): WorkChange[] {
  const out: WorkChange[] = [];
  const bld = (i: number) => (i ? p.buildings.find(b => b.index === i) : undefined);
  for (const m of p.men[tribe]?.singles ?? []) {
    if (!isWorker(m)) continue;
    const was = before.get(m.index) ?? 0, now = m.workBuilding ?? 0;
    if (was === now) continue;
    const old = bld(was), nb = bld(now);
    if (old) out.push({ man: m, building: old, assigned: false });
    if (nb) out.push({ man: m, building: nb, assigned: true });
  }
  return out;
}
