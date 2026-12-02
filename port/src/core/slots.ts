// Люди внутри постройки — слоты +0x94 (+0x90 — их число, room + 1) cBuilding 📖 (этап 50, п. 16): tPtrStorage с «дырами».
// AddMan cBuilding::vslot7 0x81b40d0 кладёт человека в ПЕРВЫЙ пустой слот; выход FUN_081b4220 / FUN_081b4250 обнуляет его слот
// (дыра остаётся); обходы (DispatchCarriers, «−» cVOBldMIB::Notify, сохранение 0x81b5900…) идут по слотам по порядку, пропуская 0.
// ✅ plus3t (школа 629: [834, 835, 794] → «−» → [0, 835, 794]), ranchfull2 (ранчо 480: [788, 0, 781] → [0, 0, 781] → вошедший 1618 —
// в слот 0). В порте Building.workers — эти слоты: 0 — пусто; хвостовые нули отбрасываются (первая дыра от этого не меняется).
// В .tsg — только занятые по порядку (u32 n × u16, как у оригинала: n — число ненулевых, загрузка — AddMan подряд).
import type { Building } from './save/types.ts';

/** Люди внутри по порядку слотов (без дыр). */
export const insideOf = (b: Pick<Building, 'workers'>): number[] => b.workers.filter(i => i !== 0);
/** Сколько людей внутри по слотам. */
export const insideCountOf = (b: Pick<Building, 'workers'>): number => b.workers.reduce((n, i) => n + (i !== 0 ? 1 : 0), 0);

/** tIterator_Storage::Add (AddMan 0x81b40d0): в первую дыру, нет дыр — в конец. menInside не трогает. */
export function addToSlots(b: Pick<Building, 'workers'>, man: number): void {
  const i = b.workers.indexOf(0);
  if (i >= 0) b.workers[i] = man; else b.workers.push(man);
}

/** FUN_081b4250 RemoveFromStorage: слот человека := 0 (дыра); хвостовые нули — прочь. Не было — false. menInside не трогает. */
export function removeFromSlots(b: Pick<Building, 'workers'>, man: number): boolean {
  const i = man !== 0 ? b.workers.indexOf(man) : -1;
  if (i < 0) return false;
  b.workers[i] = 0;
  while (b.workers.length && b.workers[b.workers.length - 1] === 0) b.workers.pop();
  return true;
}
