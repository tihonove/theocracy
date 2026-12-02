// hostilesPresent — есть ли в провинции чужие (cProvince vslot43 = FUN_081d7e40). Нужна и виду (панель постройки: кнопка
// сноса dem.raw скрыта, пока в провинции чужие — cVOBldSuper::vslot6 0x80e41e0, vtable+0xb4), и приложению (окно выхода
// cVOProvExit, app/panels/windows.ts — реэкспорт).
import type { Man, ManList, Province } from '../../../core/index.ts';

const MAX_TRIBES = 11; // число: 11 списков людей провинции (cProvince +0x40b98, шаг 0x30)
const SKIP_TRIBE = 9; // число: племя 9 пропускается (FUN_081d7e40 — «t ≠ 9»)

export const listEmpty = (l: ManList | undefined): boolean => !l || (l.groups.length === 0 && l.singles.length === 0);
const enteringTribes = (p: Province): Set<number> => {
  const out = new Set<number>();
  for (const e of p.enterPositions) for (const m of [...e.men.groups.flatMap(g => [g.leader, ...g.members]), ...e.men.singles] as Man[]) out.add(m.tribe);
  return out;
};

/**
 * hostilesPresent (cProvince vslot43 = FUN_081d7e40) 📖: есть люди игрока (список его племени или входящие отряды) и есть
 * люди другого племени t ≠ 9 (списки 0…10 или входящие). Части про миссии (провинция 0x2b при FUN_0820f240 == 0 — враг;
 * MissionList_AnyKeepsBattle — OR слота 15 списка миссий) симуляция считает через модуль миссий (MissionsModule.allDone /
 * keepsBattle: core/step.ts hostilesAtEntry при входе, combat/battle.ts по кадрам — этап 51); вид их не видит и здесь не
 * считает (слой вида не знает миссий).
 */
export function hostilesPresent(p: Province, player: number): boolean {
  const entering = enteringTribes(p);
  if (listEmpty(p.men[player]) && !entering.has(player)) return false;
  for (let t = 0; t < MAX_TRIBES; t++) {
    if (t === player || t === SKIP_TRIBE) continue;
    if (!listEmpty(p.men[t]) || entering.has(t)) return true;
  }
  return false;
}
