// Обучение и логова (education.md) 📖:
//   School_EducationEmulation 0x81b8c60 (cSchoolBuilding::vslot13) — таймер learnTime[каста] идёт, пока назначен хоть один
//   раб; по истечении один раб (из тех, кто внутри, иначе назначенный) превращается в выбранную касту (Man_CloneAsCaste);
//   cAnimalBuilding::vslot15 0x81b9470 — животное раз в *_BIRTH суток хозяину, у которого меньше *_INFERIORS.

import { SECONDS_PER_DAY, type Building, type Man, type Params, type Province } from '../core/index.ts';
import type { EmuCtx } from './emulate.ts';
import { learnTimeOf, specOf, roomOf } from './buildings.ts';
import { C } from './ids.ts';
import { alive, assign, assignedTo, cloneAsCaste, createMan, leaveBuildingClosed, putInBuilding, VOID_REASON } from './men.ts';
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

/** Раб, которого обучат: последний раб среди тех, кто внутри; нет — первый живой назначенный раб не внутри
 *  (cProvince::vslot63 0x81d4310) 📖. */
function pickStudent(p: Province, b: Building): Man | null {
  let inside: Man | null = null;
  for (const m of p.men[b.tribe]?.singles ?? []) if (m.building === b.index && m.caste === C.Slave) inside = m;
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

/** Подчинённые человека — члены его отряда (tHNode: дети узла) 📖. */
const inferiors = (p: Province, b: Building, m: Man): number =>
  p.men[b.tribe]?.groups.find(g => g.leader === m)?.members.length ?? 0;

/** cAnimalBuilding::vslot15 0x81b9470 📖 education.md «Логова»: без хозяина — таймер полный; есть хозяин и еда животного
 *  в провинции — таймер идёт; на нуле — животное хозяину с местом (сперва из тех, кто внутри). */
export function animalEmulation(e: EmuCtx, b: Building, sec: number): void {
  const spec = specOf(b.type).animal;
  if (!spec || b.birthTimer === undefined) return;
  const period = animalPeriod(b, e.params);
  const masterCaste = educatedCaste(b);
  if (masterCaste === C.none || b.assignedMen[masterCaste] === 0) { b.birthTimer = period; return; }
  if (e.L.total[spec.food] === 0) return;
  const limit = inferiorLimit(masterCaste, e.params);
  const hasRoom = (m: Man) => inferiors(e.p, b, m) < limit;
  let master: Man | null = null;
  while (sec !== 0) {
    const k = Math.min(b.birthTimer, sec);
    b.birthTimer -= k; sec -= k;
    if (b.birthTimer !== 0) continue;
    if (!master || !hasRoom(master)) {
      const all = [...e.p.men[b.tribe]?.singles ?? [], ...(e.p.men[b.tribe]?.groups.map(g => g.leader) ?? [])];
      master = all.find(m => m.building === b.index && m.caste === masterCaste && hasRoom(m))
        ?? all.find(m => m.workBuilding === b.index && m.caste === masterCaste && m.building !== b.index && hasRoom(m)) ?? null;
      if (!master) { b.birthTimer = period - sec % period; return; }
    }
    const inside = b.menInside < roomOf(b.type, e.params) && master.building !== 0;
    const animal = createMan(e.st, e.p, spec.animal, b.tribe, inside ? VOID_REASON.born : VOID_REASON.fromBuilding, e.ctx);
    if (inside) putInBuilding(b, animal); else animal.unk100 = b.index;
    addInferior(e.p, b.tribe, master, animal);
    b.birthTimer = period;
  }
}

/** Man_AddInferior 0x80a7470: животное — в отряд хозяина. Одиночка-хозяин становится лидером отряда ❓ (как список
 *  лидеров/одиночек меняется при этом — не разбирали). */
function addInferior(p: Province, tribe: number, master: Man, m: Man): void {
  const l = p.men[tribe];
  l.singles = l.singles.filter(x => x !== m);
  let g = l.groups.find(x => x.leader === master);
  if (!g) {
    l.singles = l.singles.filter(x => x !== master);
    g = { leader: master, members: [] };
    l.groups.push(g);
  }
  g.members.push(m);
}
