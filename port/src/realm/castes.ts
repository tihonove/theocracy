// Виртуальные методы людей, нужные Realm, по касте — из таблиц виртуальных методов классов cMan_* (readable/cMan_*.c:
// заголовки vtable, тела слотов — константы) 📖. Касты — порядок CASTES ядра (castes.gen.ts: «N cMan_Класс»).

import type { Man, Params } from '../core/index.ts';

/** Касты по номеру (castes.gen.ts). */
export const C = {
  sunPriest: 0, // число: номера каст (castes.gen.ts)
  spearman: 1, // число: номера каст (castes.gen.ts)
  jaguar: 2, // число: номера каст (castes.gen.ts)
  mitem: 5, // число: номера каст (castes.gen.ts)
  archer: 6, // число: номера каст (castes.gen.ts)
  governor: 7, // число: номера каст (castes.gen.ts)
  swordsman: 26, // число: номера каст (castes.gen.ts)
  chPriest: 27, // число: номера каст (castes.gen.ts)
  lama: 28, // число: номера каст (castes.gen.ts)
  lamaDriver: 30, // число: номера каст (castes.gen.ts)
  spy: 31, // число: номера каст (castes.gen.ts)
  trader: 32, // число: номера каст (castes.gen.ts)
  vampire: 38, // число: номера каст (castes.gen.ts)
  bigVampire: 39, // число: номера каст (castes.gen.ts)
} as const;

/** vslot2 (+0x10) «боец»: 1 у воинов, жрецов, героев, ягуаров, разведчика, вампиров; 0 у рабочих, рабов, лам, погонщика,
 *  торговца, собаки, наместника (cMan::vslot2 → 0) 📖. */
const FIGHTERS = new Set<number>([0, 1, 2, 3, 4, 6, 10, 13, 16, 17, 18, 21, 22, 23, 24, 26, 27, 29, 31, 33, 34, 35, 36, 37, 38, 39, 40]); // число: касты с vslot2 = 1
export const isFighter = (m: Man): boolean => FIGHTERS.has(m.casteField);

/** vslot30 (+0x80) «жрец» для силы врага в автобое: жрецы 0, 21…24, вампиры 38, 39; ChPriest 27 — `convertTimer == 0`
 *  (поле не в сохранении: после загрузки 0 ❓ → считается жрецом) 📖. */
const PRIEST_LIKE = new Set<number>([0, 21, 22, 23, 24, 27, 38, 39]); // число: касты с vslot30 = 1
export const isPriestLike = (m: Man): boolean => PRIEST_LIKE.has(m.casteField);

/** vslot33 (+0x8c) «верховный жрец»: у JudasPriest 0, 21…24 — поле isHighPriest (+0x210), у прочих 0 📖. */
export const isHighPriest = (m: Man): boolean => (m.isHighPriest ?? 0) !== 0;

/** Что ест (vslot62, +0x100): 0 только кукуруза (лама), 1 только мясо (ягуар), 2 — оба 📖. */
export const DIET = { corn: 0, meat: 1, both: 2 } as const; // число: коды vslot62 cMan
export const dietOf = (m: Man): number => (m.casteField === C.lama ? DIET.corn : m.casteField === C.jaguar ? DIET.meat : DIET.both);

/** Вместимость (vslot4, +0x18): лама — LAMA_LOAD, остальные 0 (cMan_Lama::Capacity 0x8240cf0) 📖. */
export const capacityOf = (m: Man, p: Params): number => (m.casteField === C.lama ? p.LAMA_LOAD : 0);
/** Свободное место (vslot5, +0x1c): лама — LAMA_LOAD − Σ cargo (7 ресурсов), остальные 0 (cMan_Lama::vslot5 0x8240d00,
 *  cMan::vslot5 0x80adc30) 📖 ✅ эталон этапа 48 (x25: груз склада отряда при входе — на ламах). До этапа 48 здесь было
 *  «Σ cargo» — при входе отряда в провинцию груз склада отряда не переходил на лам и пропадал с отрядом (замечание 25). */
export const freeLoadOf = (m: Man, p: Params): number => (m.casteField === C.lama ? p.LAMA_LOAD - m.cargo.reduce((a, x) => a + x, 0) : 0);
