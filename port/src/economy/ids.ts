// Номера каст и ресурсов — индексы форматов (не числа баланса): касты — таблица фабрик 0x84c9ee0 (CASTES загрузчика),
// ресурсы — индекс массивов stock/needLeft/cargo (structs.md). Берутся по имени из таблиц ядра, без литералов.

import { CASTES, RESOURCE_NAMES } from '../core/index.ts';

const caste = (n: string): number => {
  const i = CASTES.indexOf(n);
  if (i < 0) throw new Error(`нет касты ${n}`);
  return i;
};

/** Касты по имени (CASTES). `none` = 42 = CASTE_COUNT — «нет касты» ('*' = 0x2a в коде) 📖. */
export const C = {
  JudasPriest: caste('JudasPriest'), Spearman: caste('Spearman'), Jaguar: caste('Jaguar'), MitemObj: caste('MitemObj'),
  Archer: caste('Archer'), Governor: caste('Governor'), Builder: caste('Builder'), Kezmuves: caste('Kezmuves'),
  Farmer: caste('Farmer'), Woodc: caste('Woodc'), Miner: caste('Miner'), JudasPriest2: caste('JudasPriest2'),
  JudasPriest3: caste('JudasPriest3'), JudasPriest4: caste('JudasPriest4'), JudasPriest5: caste('JudasPriest5'),
  Slave: caste('Slave'), Swordsman: caste('Swordsman'), Lama: caste('Lama'), MoJaguar: caste('MoJaguar'),
  LamaDriver: caste('LamaDriver'), Spy: caste('Spy'), Trader: caste('Trader'), Comm1: caste('Comm1'),
  Dragonkiller: caste('Dragonkiller'), // Wonderbow (cMan_Dragonkiller) — изделие Hall of Wonders (armoury.ts)
  none: CASTES.length,
} as const;

const res = (n: (typeof RESOURCE_NAMES)[number]): number => RESOURCE_NAMES.indexOf(n);

/** Ресурсы: 0 кукуруза … 6 драгоценности; `none` = 7 (RES_Void, «нет ресурса»); `count` = 7 📖 structs.md. */
export const R = {
  corn: res('corn'), meat: res('meat'), wood: res('wood'), stone: res('stone'), gold: res('gold'), jade: res('jade'),
  jewel: res('jewel'), none: RESOURCE_NAMES.length, count: RESOURCE_NAMES.length,
} as const;

/** Ресурсы, что лежат на складах (без драгоценностей: суммы ёмкости — по 6 ресурсам, Building_PutStock 0x81b4830) 📖. */
export const STORED_RESOURCES = R.jewel;

/** cMan.doing: 2 — умирает, 10 — призрак (structs.md) 📖. */
export const DOING = { dying: 2, ghost: 10 } as const; // число: коды действия cMan+0x11c (structs.md)
