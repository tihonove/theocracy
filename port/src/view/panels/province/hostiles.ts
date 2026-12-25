// hostilesPresent — есть ли в провинции чужие (cProvince vslot43 = FUN_081d7e40). Нужна и виду (панель постройки: кнопка
// сноса dem.raw скрыта, пока в провинции чужие — cVOBldSuper::vslot6 0x80e41e0, vtable+0xb4), и приложению (окно выхода
// cVOProvExit, app/panels/windows.ts — реэкспорт).
import type { Man, ManList, Province } from '../../../core/index.ts';

const MAX_TRIBES = 11; // число: 11 списков людей провинции (cProvince +0x40b98, шаг 0x30)
const SKIP_TRIBE = 9; // число: племя 9 пропускается (FUN_081d7e40 — «t ≠ 9»)

export const listEmpty = (l: ManList | undefined): boolean => !l || (l.groups.length === 0 && l.singles.length === 0);
const DYING = 2, GHOST = 10; // число: doing 2 — умирает, 10 — призрак (FUN_081d7e40: «doing ∉ {2, 10}»)
/** Живой (hp > 0, doing ∉ {2, 10}) — признак FUN_081d7e40 📖 (stages/8-combat/out/mechanics.md §6.1). */
const live = (m: Man): boolean => m.cur[0] > 0 && m.doing !== DYING && m.doing !== GHOST;
/** FUN_08147e70 📖: в списке есть живой — живой командир (подчинённые — только при живом командире) или живой одиночка.
 *  Мёртвые и призраки в списках остаются (призрак — пока на него есть ссылки) и чужими не считаются: ✅ эталон этапа 100
 *  (набор d: после боя в своей 25 в списке племени 1 два призрака — повторный вход мирный, музыка 5, Escape — сразу в Realm). */
const anyLive = (l: ManList | undefined): boolean => !!l && (l.groups.some(g => live(g.leader)) || l.singles.some(live));
const liveTribesEntering = (p: Province): Set<number> => {
  const out = new Set<number>();
  // точки входа — любой живой (как core/step.ts hostilesAtEntry; ❓ подчинённые без проверки командира)
  for (const e of p.enterPositions) for (const m of [...e.men.groups.flatMap(g => [g.leader, ...g.members]), ...e.men.singles] as Man[]) if (live(m)) out.add(m.tribe);
  return out;
};

/**
 * hostilesPresent (cProvince vslot43 = FUN_081d7e40) 📖: есть живые люди игрока (список его племени или входящие отряды) и
 * есть живые люди другого племени t ≠ 9 (списки 0…10 или входящие). Живой — hp > 0 и doing ∉ {2, 10}; мёртвые и призраки не
 * считаются (этап 100, замечание 60: до этапа считались непустые списки — после победы призраки врага давали боевую музыку
 * и окно выхода cVOProvExit при повторном входе). Части про миссии (провинция 0x2b при FUN_0820f240 == 0 — враг;
 * MissionList_AnyKeepsBattle — OR слота 15 списка миссий) симуляция считает через модуль миссий (MissionsModule.allDone /
 * keepsBattle: core/step.ts hostilesAtEntry при входе, combat/battle.ts по кадрам — этап 51); вид их не видит и здесь не
 * считает (слой вида не знает миссий).
 */
export function hostilesPresent(p: Province, player: number): boolean {
  const entering = liveTribesEntering(p);
  if (!anyLive(p.men[player]) && !entering.has(player)) return false;
  for (let t = 0; t < MAX_TRIBES; t++) {
    if (t === player || t === SKIP_TRIBE) continue;
    if (anyLive(p.men[t]) || entering.has(t)) return true;
  }
  return false;
}
