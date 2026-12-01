// Постройка-выход (этап 50, п. 11; stages/50-province-enter-2/out/feedback-11.md): cBuilding::vslot34 — отказ входа при врагах
// (cProvince::vslot35 EnterBuilding). Чистые функции над типами ядра. Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { BUILDING_TYPES, type Building } from '../core/index.ts';

const EXIT_TYPES = new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']);
/** cBuilding::vslot34 (+0x90) = 1 — постройка-выход: cBld_Tent, cBld_RoadStone 📖. */
export const isExitBuilding = (b: Building): boolean => EXIT_TYPES.has(BUILDING_TYPES[b.type] ?? '');
