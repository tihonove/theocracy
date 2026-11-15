// Лагерь игрока (Caravan Camp, cBld_Tent, тип 0x34) — этап 20 (Р-1 сквозной партии) 📖 ✅ c0 этапа 13.
// Как ставит оригинал: кнопка «sator» верхней полосы провинции (DAT_085a7640, сообщение 0xc5; горячая клавиша l — +0xbc =
// 0x17, _other/080b0000-080bffff.c: `_DAT_085a76fc = 0x17`) → cVOProvince::Notify 0x80c0460 case 0xc5: FUN_081afeb0(провинция, 0x34,
// клетка под курсором, племя игрока) — постройка «в руке» (cProvince +0x10266), mouseState 5. Щелчок (cProvince 0x81e1290,
// case 5) — тот же путь, что у стройки из панели: проверка места cBuilding::vslot5 (у Tent своей нет — базовая), затем
// FUN_0813bbf0 (в конец списка построек) и vslot10 = cBld_Tent::vslot10 0x827b6d0: стадия 0, «не строится», Place
// FUN_081b3850 (места выхода перемешиваются RandomServer). Цены нет: cBldReg_Tent::vslot1 0x827b6f0 → cBld_Tent::cBld_Tent
// 0x827af40 (x, y из аргумента, 2×2, +0x13c не трогает) — needLeft пуст. Ограничений числа лагерей и проверки «есть ли люди»
// в этом пути нет 📖. Поля новой палатки — как у палатки входа отряда (realm/enter.ts newTent, ✅ эталон М4 этапа 10).

import { BUILDING_TYPES, CASTE_COUNT, type Building, type GameState } from '../core/index.ts';
import { R } from './ids.ts';
import { freeBuildingIndex } from './place.ts';

export const TENT = BUILDING_TYPES.indexOf('Tent');
export const isCamp = (type: number): boolean => type === TENT;
const TENT_SIZE = 2; // число: cBld_Tent::cBld_Tent 0x827af40 — w = h = 2

/** Новая палатка в (x, y): хэндл — первый свободный (cBuilding::cBuilding), готова, пустая, без цены; null — хэндлов нет. */
export function newCamp(s: GameState, type: number, tribe: number, x: number, y: number): Building | null {
  const index = freeBuildingIndex(s);
  if (!index) return null;
  return {
    type, index, tribe, x, y, w: TENT_SIZE, h: TENT_SIZE, stage: 0, unkC: 0, unk19: 0,
    stock: new Array<number>(R.count).fill(0), needLeft: new Array<number>(R.count).fill(0),
    assignedMen: new Array<number>(CASTE_COUNT).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: R.none,
    menInside: 0, workers: [], underConstruction: 0, unkB9: 0,
  };
}
