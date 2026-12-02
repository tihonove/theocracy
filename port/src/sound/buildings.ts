// Звук построек (этап 21): петли стройки и работы — cBuilding::vslot55 0x81b4980, логово ягуаров — cBld_Jaguarlair::vslot1
// 0x8281c20 (очередь FUN_081a3280), выход из провинции — cBuilding::vslot54 0x81b4950. Чистые функции над постройкой ядра;
// классы и флаги — table.gen.ts (BUILDINGS, BUILD — из vtable классов, extract.ts). sound-code.md §8. 📖 код, ✅ эталон, ❓.

import { BUILDING_TYPES, provinceStock, type Building, type Province } from '../core/index.ts';
import { BUILD, BUILDINGS } from './table.gen.ts';
import { insideCountOf } from '../core/index.ts';

export type BuildingClass = (typeof BUILDINGS)[string];

const NEVER: BuildingClass = { work: null, v40: 0, v43: 0, v44: 0, type: null, run: 'never', slave: null, master: null, food: null };

/** Класс постройки по типу ядра: cBld_<имя>; RoadStone_N/S/W/E — один класс cBld_RoadStone. */
export function buildingClass(type: number): BuildingClass {
  const name = BUILDING_TYPES[type] ?? '';
  return BUILDINGS[name] ?? BUILDINGS[name.replace(/_[NSWE]$/, '')] ?? NEVER; // число: нет — молчит
}

/** Снесена (cBuilding +0xb9 `demolished`; в сохранении — unkB9, этап 7: isDemolished) 📖. */
export const demolished = (b: Building): boolean => b.unkB9 !== 0;

/** Людей внутри — непустые ячейки workers (vslot55 считает их в каждой ветке) 📖; у ядра список — только занятые. */
export const insideCount = (b: Building): number => insideCountOf(b);

/**
 * cBuilding::vslot61 0x81b5b50 📖: при стройке — assignedMen строителей (BUILD.builders: 25, 8) ≠ 0; иначе не снесена и vslot62 класса:
 * always/never — константа; master (cProdBuilding/cMineBuilding::vslot62) — assignedMen[раб] || assignedMen[мастер (vslot20)];
 * school (FUN_081bd290) — (educateForever +0x22c || educateCount +0x228) && assignedMen[раб] (+0xf0); educateForever = 1 у всех
 * классов школ и казарм (cBldReg_<класс>::vslot1/vslot2 — создание и загрузка: `+0x22c = 1`, в сейв не пишется) 📖 ✅ c3 этапа 30
 * (казарма с 2 рабами при educateCount 0 — петля barmuk2), поэтому школа звучит при рабе внутри (этап 40); sacrificing (FUN_081bc5c0)
 * — флаг жертвы пирамиды +0x230 (у ядра pyramid.unk230 ❓); armoury (cArmouryBuilding::vslot62) — дерево на предмет − истрачено ≠ 0
 * ❓ (дерево на предмет — параметр selap, звуку недоступен — считаем ≠ 0) && запас дерева провинции && assignedMen[раб]; animal —
 * (cAnimalBuilding::vslot62) assignedMen[educatedCaste (vslot52)] && запас корма (vslot67) провинции (Province_GetResource 0x81d3320 = resTotal).
 */
export function works(b: Building, p: Province, c: BuildingClass = buildingClass(b.type)): boolean {
  if (b.underConstruction) return BUILD.builders.some(k => (b.assignedMen[k] ?? 0) !== 0);
  if (demolished(b)) return false;
  const men = (k: number | null | undefined) => k !== null && k !== undefined && (b.assignedMen[k] ?? 0) !== 0;
  const WOOD = 2; // число: ресурс «дерево» (provinceStock: 0 кукуруза, 1 мясо, 2 дерево) — cArmouryBuilding::vslot62 Province_GetResource(2)
  switch (c.run) {
    case 'always': return true;
    case 'master': return men(c.slave) || men(c.master);
    case 'school': return men(c.slave); // educateForever = 1 (класс) — educateCount не важен
    case 'sacrificing': return (b.pyramid?.unk230 ?? 0) !== 0;
    case 'armoury': return provinceStock(p)[WOOD] !== 0 && men(c.slave);
    case 'animal': return men(b.school?.educatedCaste) && c.food !== null && provinceStock(p)[c.food] !== 0;
    default: return false;
  }
}

/** Что делает vslot55 с AO стройки (+0x48) и работы (+0x44) в этом кадре. */
export type BuildingOp = 'volBuild' | 'loopBuild' | 'stopBuild' | 'volWork' | 'loopWork' | 'stopWork';

/**
 * cBuilding::vslot55 0x81b4980 📖 (sound-code.md §8): по слышимости `loud` громкости этого кадра и тому, звучат ли AO.
 * Снесена — стоп стройки (если звучит) и работы; не строится и без сэмпла работы — ничего. Стройка: громкость; слышно, не
 * звучит, внутри есть люди и vslot61 — петля; не слышно и звучит — стоп, если внутри нет людей или vslot61 = 0. Работа:
 * громкость; ветка по флагам класса: обычная — петля, если слышно, не звучит, есть люди и vslot61; vslot43/vslot40/тип 5 —
 * без проверки людей; vslot44 (пирамиды) — без проверок. Затем: звучит, а людей нет (или снесена) и не vslot44 — стоп.
 * Так склады (vslot40, людей нет) каждый кадр делают петлю и тут же стоп — в журнале эталона пары loop+stop ✅ march-work.
 */
export function buildingOps(b: Building, c: BuildingClass, run: boolean, loud: boolean, buildOn: boolean, workOn: boolean, inside = insideCount(b)): BuildingOp[] {
  const W = inside;
  if (demolished(b)) return [...(buildOn ? ['stopBuild' as const] : []), ...(c.work && workOn ? ['stopWork' as const] : [])];
  if (!b.underConstruction && !c.work) return [];
  if (b.underConstruction) {
    const ops: BuildingOp[] = ['volBuild'];
    if (loud && !buildOn && W && run) { ops.push('loopBuild'); buildOn = true; }
    if (!loud && buildOn && !(W && run)) ops.push('stopBuild');
    return ops;
  }
  const ops: BuildingOp[] = ['volWork'];
  const plain = !c.v44 && !c.v43 && !c.v40 && c.type !== BUILD.anyType;
  if (loud && !workOn && (c.v44 || (run && (!plain || W)))) { ops.push('loopWork'); workOn = true; }
  if (workOn && !(W && !demolished(b)) && !c.v44) ops.push('stopWork');
  return ops;
}

/** cBuilding::vslot54 0x81b4950 (выход из провинции, перед стопом фона) 📖: стоп работы; при стройке — стоп стройки. */
export function leaveOps(b: Building): BuildingOp[] {
  return [...(buildingClass(b.type).work ? ['stopWork' as const] : []), ...(b.underConstruction ? ['stopBuild' as const] : [])];
}

/** cBld_Jaguarlair::vslot1 0x8281c20 📖: тик очереди логова — vslot61 и не строится и не снесено. */
export const lairTicks = (b: Building, run: boolean): boolean => run && !b.underConstruction && !demolished(b);
