// Люди для магии: поиск по номеру, опыт жреца (Man_AddXP), смерть жертвы (Man_Die в здании), выход из здания.
// Свои копии того, что делают экономика и бой (модули друг друга не видят — только ядро). Пометки: ✅ эталон, 📖 код, ❓.

import {
  CASTE_PROPS, MAX_XP, NO_LEAD_PCT, recalcStats, type Building, type GameState, type Man, type ManGroup, type Params, type Province,
} from '../core/index.ts';
import { clearPlaces, removeFromSlots } from '../core/index.ts';

/** doing +0x11c 📖: 2 умирает, 10 призрак. */
export const DOING_DYING = 2, DOING_GHOST = 10; // число: коды doing (combat/live.ts DOING)
const HP = 0; // число: индекс HP в cur/max
/** Причина «нет места» +0xfc: 2 — вышел из здания (cVoidPosReason) 📖. */
const VOID_FROM_BUILDING = 2; // число: код cVoidPosReason
const PCT = 100; // число: качество племени по умолчанию 100 % ❓ (племя без записи; так же экономика и бой)
const QUALITY_DEFAULT: readonly number[] = [PCT, PCT, PCT, PCT];

/** Жив: HP > 0, не умирает, не призрак (условие Spell_Finish: hp > 0 && doing ∉ {2, 10}) 📖. */
export const alive = (m: Man): boolean => m.cur[HP] > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;

/** Все люди провинции: по племенам — отряды (члены, потом командир), затем одиночки (порядок обхода оригинала) 📖. */
export function* menOf(p: Province): Generator<{ man: Man; tribe: number; group: ManGroup | null }> {
  for (let t = 0; t < p.men.length; t++) {
    const l = p.men[t];
    for (const g of l.groups) {
      for (const m of g.members) yield { man: m, tribe: t, group: g };
      yield { man: g.leader, tribe: t, group: g };
    }
    for (const m of l.singles) yield { man: m, tribe: t, group: null };
  }
}

/** manByIndex[idx] в провинции (живые и призраки); нет — null. */
export function manByIndex(p: Province, idx: number): Man | null {
  if (!idx) return null;
  for (const e of menOf(p)) if (e.man.index === idx) return e.man;
  return null;
}

/** Проценты командира для пересчёта: подчинённый в отряде — leadPct командира, иначе 100 (Man_RecalcStats; как бой) 📖. */
function leadPctOf(p: Province, m: Man): readonly number[] {
  for (const e of menOf(p)) if (e.man === m) return e.group && e.group.leader !== m ? e.group.leader.leadPct : NO_LEAD_PCT;
  return NO_LEAD_PCT;
}

/** Man_AddXP 0x8098d70: xp += n (u32), не больше MAX_XP, Man_RecalcStats (качество племени, проценты командира) 📖. */
export function addXp(s: GameState, p: Province, m: Man, n: number, P: Params): void {
  if (!alive(m)) return;
  const x = (m.xp + n) >>> 0;
  m.xp = x > MAX_XP ? MAX_XP : x;
  recalcStats(m, s.save.game.tribes[m.tribe]?.unkRect ?? QUALITY_DEFAULT, P, leadPctOf(p, m));
}

/** Убрать человека из здания: список людей внутри (+0x90…) и счётчик +0xac. */
function outOfBuilding(b: Building, m: Man): void {
  if (removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--; // FUN_081b4220: слот — дыра (этап 50, п. 16)
  m.building = 0;
}

/** Man_Die 0x8098980 человека в здании (жертва): HP := 0, FUN_080974d0 — в здании сразу призрак (Man_Vaporize: doing 10,
 *  из здания), снять с работы (cProvince::vslot61: AssignedMen[каста]−−) 📖. Призрак порт убирает из списков провинции
 *  сразу ❓ (как экономика в cloneAsCaste: ссылки manRefs не ведутся). Выпадение предметов (FUN_080a83b0) не делается ❓ —
 *  у рабов предметов нет. */
export function dieInBuilding(p: Province, b: Building, m: Man): void {
  m.cur[HP] = 0;
  m.doing = DOING_GHOST;
  outOfBuilding(b, m);
  if (m.workBuilding) {
    const w = p.buildings.find(x => x.index === m.workBuilding);
    if (w && w.assignedMen[m.caste] > 0) w.assignedMen[m.caste]--;
    m.workBuilding = 0;
  }
  const l = p.men[m.tribe];
  if (!l) return;
  l.singles = l.singles.filter(x => x !== m);
  for (const g of l.groups) if (g.members.includes(m)) { clearPlaces(g.leader, m); g.members = g.members.filter(x => x !== m); }
}

/** cProvince::vslot36 0x81d2ca0 LeaveBuilding — ветка «не в реальном режиме»: +0xfc := 2 (вышел из здания), +0x100 := здание,
 *  из здания 📖. В открытой провинции оригинал ставит человека у выхода (FUN_081b4360) и шлёт на работу (Man_GoToWork) —
 *  порт так не делает ❓ (место на карте — расстановка людей ядра/боя). */
export function leaveBuilding(b: Building, m: Man): void {
  outOfBuilding(b, m);
  m.voidPosReason = VOID_FROM_BUILDING;
  m.unk100 = b.index;
}

/** Каста жреца — класс cMan_JudasPriest* (vslot42 = 6): JudasPriest, JudasPriest2…5 📖 (save: EXTRA 'priest'). */
export const PRIEST_CASTES: ReadonlySet<number> = new Set([0, 21, 22, 23, 24]); // число: касты JudasPriest…JudasPriest5
export const isPriest = (m: Man): boolean => PRIEST_CASTES.has(m.caste) && CASTE_PROPS[m.caste] !== null;

/** Командир человека (+0xc leader): отряд, где он подчинённый; нет — null 📖. */
export function leaderOf(p: Province, m: Man): Man | null {
  for (const g of p.men[m.tribe]?.groups ?? []) if (g.members.includes(m)) return g.leader;
  return null;
}

/** Подчинённые командира по порядку списка +0x10 (копия) 📖. */
export function inferiorsOf(p: Province, m: Man): Man[] {
  return (p.men[m.tribe]?.groups.find(g => g.leader === m)?.members ?? []).slice();
}
