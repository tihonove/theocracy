// Обучение и логова (education.md) 📖:
//   School_EducationEmulation 0x81b8c60 (cSchoolBuilding::vslot13) — таймер learnTime[каста] идёт, пока назначен хоть один
//   раб; по истечении один раб (из тех, кто внутри, иначе назначенный) превращается в выбранную касту (Man_CloneAsCaste);
//   cAnimalBuilding::vslot15 0x81b9470 — животное раз в *_BIRTH суток хозяину, у которого меньше *_INFERIORS.

import { SECONDS_PER_DAY, type Building, type Man, type Params, type Province } from '../core/index.ts';
import type { EmuCtx } from './emulate.ts';
import { learnTimeOf, specOf, roomOf } from './buildings.ts';
import { C } from './ids.ts';
import { alive, assign, assignedTo, cloneAsCaste, createMan, leaveBuildingClosed, putInBuilding, recalcMan, VOID_REASON } from './men.ts';
import { schoolDaysLeft, educationLevel } from './formulas.ts';

/** «Учить без конца» (+0x22c) в сохранении нет — его ставит конструктор класса: школы, казармы, дворец, логова — 1,
 *  пирамиды — 0 (cBldReg_<тип>::CreateAt/LoadFromStream: «+0x22c = 1/0», cBld_Bossbld/Lamal/Jaguarlair) 📖. С ним
 *  счётчик «сколько выучить» не нужен (Inc/DecEducationCount — Fatal «Ez folyamatosan tanit»): учат, пока есть раб. */
export const teachesForever = (b: Building): boolean => specOf(b.type).kind !== 'pyramid';

/** Изучаемая каста школы (vslot52 = educatedCaste +0x224) 📖. */
export const educatedCaste = (b: Building): number => b.school?.educatedCaste ?? C.none;

/** Срок обучения изучаемой касты, с (learnTime[каста]) 📖. */
export const termOf = (b: Building, params: Params): number => learnTimeOf(b.type, educatedCaste(b), params, SECONDS_PER_DAY);

/** Идёт ли обучение: (без конца или осталось выучить) и назначен раб (School_DaysLeft) 📖. */
export const learning = (b: Building): boolean =>
  !!b.school && (teachesForever(b) || b.school.educateCount !== 0) && b.assignedMen[C.Slave] !== 0;

/** «Days left» школы (School_DaysLeft 0x81b90d0): при обучении round(таймер/сутки), иначе −1 и сброс: count = 0,
 *  таймер = полный срок (функция панели меняет состояние — как в оригинале) 📖 ✅ E1–E3, B6. */
export function daysLeft(b: Building, params: Params): number {
  if (!b.school) return -1;
  if (learning(b)) return schoolDaysLeft(b.school.learnTimer, true);
  b.school.educateCount = 0;
  b.school.learnTimer = termOf(b, params);
  return -1;
}

/** Уровень обучения, % (School_EducationLevel 0x81b9170) 📖. */
export function schoolLevel(b: Building, params: Params): number {
  if (!b.school || !learning(b)) return 0;
  return educationLevel(termOf(b, params), b.school.learnTimer);
}

/** Выбрать касту обучения (School_SetEducatedType 0x81b9230): другая каста — таймер = полный срок; 0 — здесь не учат 📖. */
export function setEducatedType(b: Building, caste: number, params: Params): boolean {
  if (!b.school || learnTimeOf(b.type, caste, params, SECONDS_PER_DAY) === 0) return false;
  if (b.school.educatedCaste !== caste) {
    b.school.educatedCaste = caste;
    b.school.learnTimer = termOf(b, params);
  }
  return true;
}

/** Стрелки числа рабов пирамиды (cVOAdjustableNumber → cVOBldPyramid::Notify 0x80f1270, этап 16) 📖:
 *  IncEducationCount FUN_081b92d0 — +1, пока меньше назначенных рабов (+0xf0), иначе (у игрока) предупреждение
 *  warning_noslaveedu → false; DecEducationCount FUN_081b93c0 — −1, пока не 0; затем оба — count = min(count, рабов).
 *  У «учит без конца» (школы, казармы, дворец, логова) оригинал падает (Fatal) — здесь ничего не меняется (false). */
export function stepEducationCount(b: Building, delta: number): boolean {
  if (!b.school || teachesForever(b)) return false;
  const slaves = b.assignedMen[C.Slave];
  let n = b.school.educateCount >>> 0, ok = true;
  if (delta > 0) { if (n < slaves) n++; else ok = false; } else if (n !== 0) n--;
  b.school.educateCount = Math.min(n, slaves);
  return ok;
}

/** Раб, которого обучат: последний раб **по местам здания** (+0x90/+0x94, обход всех занятых мест, каста 0x19); нет —
 *  первый живой назначенный раб не внутри (cProvince::vslot63 0x81d4310) 📖 ✅ b10 (места [1273, 1279, 795, 1288, 1282] —
 *  учится 1282; до этапа 47 порт брал последнего по списку одиночек провинции — 1288). */
function pickStudent(p: Province, b: Building): Man | null {
  const men = byIndex(p, b.tribe);
  let inside: Man | null = null;
  for (const i of b.workers) { const m = i ? men.get(i) : undefined; if (m && m.caste === C.Slave) inside = m; }
  if (inside) return inside;
  return assignedTo(p, b, C.Slave).find(m => alive(m) && m.building !== b.index) ?? null;
}

/** School_EducationEmulation 0x81b8c60 📖 (школы, казармы, дворец, пирамиды, логова). */
export function educationEmulation(e: EmuCtx, b: Building, sec: number): void {
  const sc = b.school;
  if (!sc || educatedCaste(b) === C.none) return;
  const term = termOf(b, e.params);
  if (b.assignedMen[C.Slave] === 0) { sc.educateCount = 0; sc.learnTimer = term; return; }
  const forever = teachesForever(b);
  if (!(forever || sc.educateCount !== 0) || sec === 0) return;
  do {
    const k = Math.min(sc.learnTimer, sec);
    sc.learnTimer -= k; sec -= k;
    if (sc.learnTimer !== 0) continue;
    sc.learnTimer = term;
    if (!forever) sc.educateCount--;
    const slave = pickStudent(e.p, b);
    if (!slave) return;
    leaveBuildingClosed(e.p, slave); // LeaveBuilding (vslot38 0x98), +0xfc = 2, +0x100 = школа, места нет 📖
    slave.voidPosReason = VOID_REASON.fromBuilding; slave.unk100 = b.index;
    const caste = educatedCaste(b);
    const man = cloneAsCaste(e.st, e.p, slave, caste, e.ctx);
    if (!man) return;
    if (e.p.eduQuota[caste] !== 0) e.p.eduQuota[caste]--;
    assign(e.p, man, b, e.params);
    e.ctx.emit({ type: 'educated', province: e.index, building: b.index, caste, man: man.index });
    if (b.assignedMen[C.Slave] === 0) return;
    if (!forever && sc.educateCount === 0) return;
  } while (sec !== 0);
}

/** Период рождения животного, с (+0x234 = *_BIRTH · сутки) 📖. */
export const animalPeriod = (b: Building, params: Params): number => {
  const a = specOf(b.type).animal;
  return a ? params[a.birthDays] * SECONDS_PER_DAY : 0;
};

/** Предел подчинённых хозяина: погонщик — LAMADRIVER_INFERIORS, хозяин ягуаров — MOJAGUAR_INFERIORS, иначе 120 📖. */
function inferiorLimit(caste: number, params: Params): number {
  if (caste === C.LamaDriver) return params.LAMADRIVER_INFERIORS;
  if (caste === C.MoJaguar) return params.MOJAGUAR_INFERIORS;
  return OTHER_LIMIT;
}
const OTHER_LIMIT = 0x78; // число: «uVar9 = 0x78» в cAnimalBuilding::vslot15 — предел для прочих каст

/** Подчинённые человека — члены его отряда (tHNode: дети узла, список +0x10) 📖. */
const inferiors = (p: Province, b: Building, m: Man): number =>
  p.men[b.tribe]?.groups.find(g => g.leader === m)?.members.length ?? 0;

/** Люди провинции по номеру (места здания +0x94 хранят номера). */
function byIndex(p: Province, tribe: number): Map<number, Man> {
  const out = new Map<number, Man>();
  const l = p.men[tribe];
  if (!l) return out;
  for (const m of l.singles) out.set(m.index, m);
  for (const g of l.groups) { out.set(g.leader.index, g.leader); for (const m of g.members) out.set(m.index, m); }
  return out;
}

/** cAnimalBuilding::vslot15 0x81b9470 (AnimalBuilding_AssignToMaster) 📖, этап 47 (замечание 21, research-21.md §1.3):
 *  нет назначенного мастера (AssignedMen[vslot52]) — таймер полный; нет еды животного в провинции (vslot68) — стоит; иначе
 *  таймер идёт; на нуле — хозяин:
 *  1) обход мест логова (+0x94) по порядку: каста vslot52 и подчинённых меньше предела — хозяин; полный — приказ «выйти»
 *     (FUN_080a8b60: userCmd 5 — шов боя leaveOrder) и дальше;
 *  2) никого — cProvince::vslot64: только список НЕ-командиров (+0x40bb0) — каста vslot52, место работы — логово, не в нём;
 *     погонщик и хозяин ягуаров — касты-командиры (список +0x40b98), поэтому снаружи хозяина не бывает;
 *  нет хозяина — таймер = период − остаток mod период. Животное — внутри, если мест хватает (menInside < room) и хозяин в
 *  каком-то здании (+0xe9 ≠ 0), иначе снаружи (+0xfc = 2, +0x100 = логово); Man_AddInferior; таймер = период.
 *  Хозяина ищут заново в первый раз за вызов и когда у прежнего подчинённых стало ровно предел. Прежний при этом НЕ сбрасывается
 *  (local_20 = [ebp−0x1c] пишется только в 0x81b953d, 0x81b9720, 0x81b98e6): не нашлось другого среди людей логова — остаётся он,
 *  vslot64 не зовётся (0x81b97b3), и животное рождается, хотя отдать его некому: Man_AddInferior сверх предела не берёт — оно
 *  остаётся одиночкой. Так до конца вызова: полный мастер даёт приплод, если хоть одно животное за вызов в отряд попало
 *  ✅ save09, human (этап 104: 20 лам на логово за вызов, из них в отряд — до 10). */
export function animalEmulation(e: EmuCtx, b: Building, sec: number): void {
  const spec = specOf(b.type).animal;
  if (!spec || b.birthTimer === undefined) return;
  const period = animalPeriod(b, e.params);
  const masterCaste = educatedCaste(b);
  if (masterCaste === C.none || b.assignedMen[masterCaste] === 0) { b.birthTimer = period; return; }
  if (e.L.total[spec.food] === 0) return;
  let master: Man | null = null;
  while (sec !== 0) {
    const k = Math.min(b.birthTimer, sec);
    b.birthTimer -= k; sec -= k;
    if (b.birthTimer !== 0) continue;
    if (!master || inferiors(e.p, b, master) === inferiorLimit(master.caste, e.params)) {
      master = findMaster(e, b, masterCaste, master);
      if (!master) { b.birthTimer = period - sec % period; return; }
    }
    const inside = b.menInside < roomOf(b.type, e.params) && master.building !== 0;
    // внутри — cProvince::vslot56: +0xfc не трогает, остаётся от cMan::cMan (FUN_080ad960: 3) ✅ a1 (лама 285: +0xfc = 3);
    // снаружи — vslot55: +0xfc = 2, +0x100 = логово 📖
    const animal = createMan(e.st, e.p, spec.animal, b.tribe, inside ? VOID_REASON.none : VOID_REASON.fromBuilding, e.ctx);
    if (inside) putInBuilding(b, animal); else animal.unk100 = b.index;
    if (inferiors(e.p, b, master) < inferiorLimit(master.caste, e.params)) { // полный отряд — Man_AddInferior ничего не делает ✅ human
      addInferior(e.p, b.tribe, master, animal);
      recalcMan(e.st, animal, master, e.params); // Man_AddInferior +0x34e: Man_RecalcStats с процентами командира 📖
    }
    b.birthTimer = period;
  }
}

/** Поиск хозяина животного (часть cAnimalBuilding::vslot15 и cProvince::vslot64 0x81d43d0) 📖 — см. animalEmulation;
 *  `prev` — прежний хозяин: остаётся, если в логове другого нет. */
function findMaster(e: EmuCtx, b: Building, caste: number, prev: Man | null): Man | null {
  const men = byIndex(e.p, b.tribe);
  for (const idx of b.workers) {
    const m = idx ? men.get(idx) : undefined;
    if (!m || m.caste !== caste) continue;
    if (inferiors(e.p, b, m) < inferiorLimit(m.caste, e.params)) return m;
    e.ctx.leaveOrder?.(m); // FUN_080a8b60(хозяин): userCmd 5 «выйти» в памяти — исполнит кадр провинции (в закрытой — при входе) ✅ b1
  }
  if (prev) return prev;
  for (const m of e.p.men[b.tribe]?.singles ?? []) { // vslot64: только не-командиры (IS_LEADER_CASTE = 0)
    if (m.caste !== caste || m.workBuilding !== b.index || m.building === b.index || !alive(m)) continue;
    if (inferiors(e.p, b, m) < inferiorLimit(m.caste, e.params)) return m;
  }
  return null;
}

/** Man_AddInferior 0x80a7470: животное — в отряд хозяина, **в начало списка** подчинённых (firstInferior := новый, как
 *  combat/squad.ts addInferior) 📖 ✅ b10e (этап 47, Р9: порядок обхода/расстановки отряда при входе). Одиночка-хозяин
 *  становится лидером отряда ❓ (как список лидеров/одиночек меняется при этом — не разбирали). */
function addInferior(p: Province, tribe: number, master: Man, m: Man): void {
  const l = p.men[tribe];
  l.singles = l.singles.filter(x => x !== m);
  let g = l.groups.find(x => x.leader === master);
  if (!g) {
    l.singles = l.singles.filter(x => x !== master);
    g = { leader: master, members: [] };
    l.groups.push(g);
  }
  g.members.unshift(m);
}
