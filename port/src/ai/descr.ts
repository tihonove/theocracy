// Описание ИИ племени — data/descr/tribe/tribe%d.dsc (27 чисел; загрузчик EmpireAI_LoadDescr 0x8050610) 📖.
// В сохранении эти числа не хранятся: EmpireAI_Load 0x8050350 перечитывает файл по номеру племени cEmpireAI+1.
// Номера значений — порядок файла (TRIBE_FIELDS загрузчика этапа 2); касты весов — по cCasteCounter::AddCaste в
// EmpireAI_LoadDescr (смещение в массиве весов / 4).

import { CASTES, CASTE_COUNT, type SimContext } from '../core/index.ts';

/** Числа описания, нужные ИИ (поля cEmpireAI). */
export interface AiDescr {
  /** +0x2? «Fovaros»: номер провинции-столицы; −1 — нет (байт 255 → char −1). */
  capital: number;
  /** cCasteCounter весов армии по касте 0…41 (+0x2c). */
  weights: number[];
  capitalArmy: number;   // u16
  fadeDays: number;      // u16
  growth: number;        // u32
  quality: number;       // u16
  workerPercent: number; // u16
  slavePercent: number;  // u16
  /** 0 война всем, 1 мир, 2 экспансия, 3 — неверный (Fatal в CalculateDiplomacy). */
  diplomacyType: number;
}

/** Номера значений tribe%d.dsc (TRIBE_FIELDS). */
const V = {
  capital: 0, // число: номер значения в файле (TRIBE_FIELDS)
  weightsFirst: 1, // число: номер значения в файле (TRIBE_FIELDS)
  capitalArmy: 18, // число: номер значения в файле (TRIBE_FIELDS)
  fadeDays: 19, // число: номер значения в файле (TRIBE_FIELDS)
  growth: 20, // число: номер значения в файле (TRIBE_FIELDS)
  quality: 21, // число: номер значения в файле (TRIBE_FIELDS)
  workers: 22, // число: номер значения в файле (TRIBE_FIELDS)
  slaves: 23, // число: номер значения в файле (TRIBE_FIELDS)
  diplomacy: 24, // число: номер значения в файле (TRIBE_FIELDS)
} as const;

/** Касты весов 1…17 по порядку файла (EmpireAI_LoadDescr, case 1…0x11: смещения 0, 0x54, 0x58, 0x5c, 0x60, 0x68, 4,
 *  0x18, 0xa0, 0x74, 8, 0x7c, 0x44, 0x48, 0x34, 0x40, 0x6c массива весов) 📖. */
export const WEIGHT_CASTES: readonly number[] = [
  'JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5', 'Swordsman', 'Spearman', 'Archer',
  'Dragonkiller', 'MoJaguar', 'Jaguar', 'Spy', 'Lovas', 'Musketas', 'Cortes', 'Agyus', 'ChPriest',
].map(n => CASTES.indexOf(n));

const U16 = 0xffff, BYTE = 0xff; // число: ширина полей cEmpireAI (short, char)
/** Значение дипломатии в файле → diplomacyType (case 0x18: 2→1, 1→0, 3→2, прочее → 3) 📖. */
const DIPLOMACY: Readonly<Record<number, number>> = { 1: 0, 2: 1, 3: 2 }; // число: коды файла и поля diplomacyType
export const DIPLOMACY_WRONG = 3; // число: diplomacyType «Wrong diplomacy type»
export const DIPLOMACY_TYPE = { warAll: 0, peace: 1, expansion: 2 } as const; // число: значения diplomacyType

/** Разобрать числа описания (null — нет файла: ИИ племени не работает, в оригинале — Fatal ❓). */
export function aiDescr(ctx: SimContext, tribe: number): AiDescr | null {
  const d = ctx.tribeDescr?.(tribe);
  if (!d) return null;
  const weights = new Array<number>(CASTE_COUNT).fill(0);
  WEIGHT_CASTES.forEach((c, i) => { weights[c] += d[V.weightsFirst + i]; });
  const cap = d[V.capital] & BYTE;
  return {
    capital: cap === BYTE ? -1 : cap,
    weights,
    capitalArmy: d[V.capitalArmy] & U16,
    fadeDays: d[V.fadeDays] & U16,
    growth: d[V.growth] >>> 0,
    quality: d[V.quality] & U16,
    workerPercent: d[V.workers] & U16,
    slavePercent: d[V.slaves] & U16,
    diplomacyType: DIPLOMACY[d[V.diplomacy]] ?? DIPLOMACY_WRONG,
  };
}

/** Качество армии племени (cTribe::GetArmyQuality 0x815b090): у племени с ИИ — quality из описания, иначе 100 📖. */
export function armyQuality(hasAi: boolean, d: AiDescr | null): number {
  return hasAi && d ? d.quality : NO_AI_QUALITY;
}
const NO_AI_QUALITY = 100; // число: cTribe::GetArmyQuality — «return 100» без ИИ
