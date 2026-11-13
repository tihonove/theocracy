// СГЕНЕРИРОВАНО stages/7-economy/src/gen_castes.py из бинарника theocracy.real (не selap: .data и статические
// инициализаторы классов cMan_*). Не править руками. Что откуда — в docstring скрипта.

/** Свойства касты cCasteProperties (PTR_DAT_084c9ee0[каста] − 0x3c). */
export interface CasteProps {
  /** +1 новичок и +0x11 ветеран: HP, ST, ATT, DEF. */
  novice: readonly number[]; veteran: readonly number[];
  /** +0x24 сфера (5 — нет), +0x28 мана за жертву, +0x2c мана за жертву на 1000 опыта, +0x30 обзор, +0x34 скорость, +0x35 сопротивления. */
  sphere: number; mana: number; mana1000: number; vision: number; speed: number; resist: number;
}

/** По касте 0…41; null — касты нет (9, 11, 12). */
export const CASTE_PROPS: readonly (CasteProps | null)[] = [
  { novice: [90, 6400, 0, 35], veteran: [130, 12000, 0, 35], sphere: 0, mana: 250, mana1000: 200, vision: 8, speed: 110, resist: 50 }, // 0 cMan_JudasPriest
  { novice: [90, 9000, 30, 15], veteran: [150, 17000, 55, 35], sphere: 5, mana: 60, mana1000: 30, vision: 8, speed: 80, resist: 0 }, // 1 cMan_Spearman
  { novice: [180, 15000, 100, 50], veteran: [200, 20000, 120, 60], sphere: 5, mana: 0, mana1000: 10, vision: 10, speed: 200, resist: 0 }, // 2 cMan_Jaguar
  { novice: [40, 25000, 130, 90], veteran: [40, 25000, 130, 90], sphere: 5, mana: 0, mana1000: 0, vision: 7, speed: 150, resist: 30 }, // 3 cMan_Shadow
  { novice: [300, 25000, 25, 80], veteran: [300, 25000, 25, 80], sphere: 5, mana: 0, mana1000: 0, vision: 5, speed: 70, resist: 100 }, // 4 cMan_Stonewarrior
  { novice: [1, 1, 1, 1], veteran: [1, 1, 1, 1], sphere: 5, mana: 0, mana1000: 0, vision: 5, speed: 0, resist: 0 }, // 5 cMitemObj
  { novice: [80, 8000, 25, 10], veteran: [140, 16000, 55, 20], sphere: 5, mana: 60, mana1000: 30, vision: 9, speed: 100, resist: 0 }, // 6 cMan_Archer
  { novice: [240, 12000, 0, 0], veteran: [240, 12000, 0, 0], sphere: 5, mana: 300, mana1000: 0, vision: 10, speed: 70, resist: 0 }, // 7 cMan_Governor
  { novice: [60, 8000, 0, 0], veteran: [70, 9000, 0, 0], sphere: 5, mana: 72, mana1000: 0, vision: 7, speed: 95, resist: 0 }, // 8 cMan_Builder
  null, // 9
  { novice: [150, 13000, 10, 25], veteran: [250, 25000, 20, 45], sphere: 5, mana: 60, mana1000: 30, vision: 10, speed: 100, resist: 10 }, // 10 cMan_Comm1
  null, // 11
  null, // 12
  { novice: [200, 25000, 120, 75], veteran: [200, 25000, 150, 75], sphere: 5, mana: 0, mana1000: 0, vision: 13, speed: 120, resist: 100 }, // 13 cMan_Cortes
  { novice: [60, 8000, 0, 0], veteran: [70, 9000, 0, 0], sphere: 5, mana: 75, mana1000: 0, vision: 7, speed: 105, resist: 0 }, // 14 cMan_Kezmuves
  { novice: [60, 8000, 0, 0], veteran: [70, 9000, 0, 0], sphere: 5, mana: 48, mana1000: 0, vision: 8, speed: 105, resist: 0 }, // 15 cMan_Farmer
  { novice: [220, 15000, 170, 50], veteran: [280, 19000, 210, 50], sphere: 5, mana: 0, mana1000: 0, vision: 12, speed: 70, resist: 40 }, // 16 cMan_Agyus
  { novice: [250, 20000, 70, 50], veteran: [290, 25000, 90, 60], sphere: 5, mana: 0, mana1000: 0, vision: 11, speed: 180, resist: 33 }, // 17 cMan_Lovas
  { novice: [100, 10000, 90, 45], veteran: [160, 18000, 110, 55], sphere: 5, mana: 0, mana1000: 0, vision: 11, speed: 90, resist: 25 }, // 18 cMan_Musketas
  { novice: [70, 8000, 0, 0], veteran: [80, 9000, 0, 0], sphere: 5, mana: 50, mana1000: 0, vision: 8, speed: 100, resist: 0 }, // 19 cMan_Woodc
  { novice: [70, 9000, 0, 0], veteran: [80, 10000, 0, 0], sphere: 5, mana: 52, mana1000: 0, vision: 7, speed: 95, resist: 0 }, // 20 cMan_Miner
  { novice: [90, 8000, 0, 50], veteran: [110, 14500, 0, 60], sphere: 1, mana: 250, mana1000: 200, vision: 8, speed: 70, resist: 75 }, // 21 cMan_JudasPriest2
  { novice: [60, 8500, 0, 50], veteran: [70, 16000, 0, 60], sphere: 2, mana: 250, mana1000: 200, vision: 9, speed: 90, resist: 80 }, // 22 cMan_JudasPriest3
  { novice: [150, 9300, 0, 15], veteran: [210, 19000, 0, 15], sphere: 3, mana: 250, mana1000: 200, vision: 8, speed: 80, resist: 50 }, // 23 cMan_JudasPriest4
  { novice: [100, 5300, 0, 35], veteran: [120, 11000, 0, 45], sphere: 4, mana: 250, mana1000: 200, vision: 8, speed: 100, resist: 50 }, // 24 cMan_JudasPriest5
  { novice: [50, 8000, 0, 0], veteran: [60, 9000, 0, 0], sphere: 5, mana: 35, mana1000: 0, vision: 6, speed: 100, resist: 0 }, // 25 cMan_Slave
  { novice: [120, 12000, 40, 30], veteran: [190, 19000, 70, 50], sphere: 5, mana: 60, mana1000: 30, vision: 7, speed: 100, resist: 0 }, // 26 cMan_Swordsman
  { novice: [140, 12000, 0, 0], veteran: [140, 16000, 0, 0], sphere: 5, mana: 0, mana1000: 0, vision: 13, speed: 90, resist: 100 }, // 27 cMan_ChPriest
  { novice: [120, 25000, 0, 0], veteran: [120, 25000, 0, 0], sphere: 5, mana: 10, mana1000: 10, vision: 6, speed: 120, resist: 0 }, // 28 cMan_Lama
  { novice: [150, 13000, 15, 25], veteran: [190, 20000, 25, 45], sphere: 5, mana: 100, mana1000: 50, vision: 11, speed: 130, resist: 0 }, // 29 cMan_MoJaguar
  { novice: [70, 8000, 0, 5], veteran: [70, 8000, 0, 5], sphere: 5, mana: 80, mana1000: 0, vision: 8, speed: 110, resist: 0 }, // 30 cMan_LamaDriver
  { novice: [90, 20000, 0, 30], veteran: [100, 20000, 0, 30], sphere: 5, mana: 110, mana1000: 30, vision: 18, speed: 130, resist: 20 }, // 31 cMan_Spy
  { novice: [140, 70000, 0, 0], veteran: [10000, 140, 0, 0], sphere: 5, mana: 125, mana1000: 0, vision: 8, speed: 80, resist: 10 }, // 32 cMan_Trader
  { novice: [250, 20000, 77, 61], veteran: [250, 20000, 77, 61], sphere: 5, mana: 300, mana1000: 200, vision: 10, speed: 120, resist: 50 }, // 33 cMan_Swordsman_Hero
  { novice: [230, 18000, 60, 53], veteran: [230, 18000, 60, 53], sphere: 5, mana: 300, mana1000: 200, vision: 11, speed: 100, resist: 50 }, // 34 cMan_Spearman_Hero
  { novice: [210, 17000, 50, 43], veteran: [210, 17000, 50, 43], sphere: 5, mana: 300, mana1000: 200, vision: 11, speed: 110, resist: 50 }, // 35 cMan_Archer_Hero
  { novice: [260, 22000, 100, 60], veteran: [300, 25000, 140, 70], sphere: 5, mana: 0, mana1000: 0, vision: 12, speed: 190, resist: 75 }, // 36 cMan_MainKnight
  { novice: [150, 20000, 120, 55], veteran: [200, 24000, 140, 65], sphere: 5, mana: 0, mana1000: 0, vision: 13, speed: 100, resist: 66 }, // 37 cMan_MainMusketeer
  { novice: [100, 20000, 40, 40], veteran: [100, 20000, 60, 60], sphere: 5, mana: 0, mana1000: 0, vision: 7, speed: 160, resist: 33 }, // 38 cMan_Vampire
  { novice: [300, 25000, 60, 70], veteran: [300, 25000, 60, 70], sphere: 5, mana: 0, mana1000: 0, vision: 8, speed: 200, resist: 75 }, // 39 cMan_BigVampire
  { novice: [300, 20000, 200, 30], veteran: [300, 20000, 250, 30], sphere: 5, mana: 150, mana1000: 75, vision: 10, speed: 50, resist: 10 }, // 40 cMan_Dragonkiller
  { novice: [300, 10000, 0, 0], veteran: [300, 10000, 0, 0], sphere: 5, mana: 0, mana1000: 0, vision: 5, speed: 100, resist: 0 }, // 41 cMan_Dog
];

/** Предел максимумов HP, ST, ATT, DEF (.data 0x84c861d…, Man_RecalcStats 0x80937f0). */
export const STAT_CAP: readonly number[] = [300, 25000, 200, 90];
/** Опыт ветерана (.data 0x84c8639). */
export const MAX_XP = 1000;
/** Лидерская каста (IS_LEADER_CASTE .data 0x84c7740). */
export const IS_LEADER_CASTE: readonly boolean[] = [false, false, false, false, false, false, false, false, false, false, true, false, false, true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, true, true, false, false, true, true, true, true, true, false, true, false, false];
