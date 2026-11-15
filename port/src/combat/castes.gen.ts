// СГЕНЕРИРОВАНО stages/8-combat/src/gen_combat_castes.py из псевдокода классов cMan_* и бинарника theocracy.real
// (не selap: .data и константы виртуальных методов). Не править руками. Что откуда — в docstring скрипта.

/** Боевые свойства касты — виртуальные методы класса cMan_<имя>. */
export interface CasteCombat {
  /** vslot2: боец (усталость, скорость от ST). */ fighter: boolean;
  /** vslot8 / vslot9: базовая перезарядка ближнего удара / выстрела, кадры. */ meleeDelay: number; shootDelay: number;
  /** vslot10: вид снаряда 0 стрела, 1 копьё, 2 пуля, 3 ядро/ракета, 4 нет. */ missile: number;
  /** vslot12: дальность выстрела (у героя-лучника — без HERO12_RANGE_MOD). */ range: number;
  /** vslot19: стрелок. */ shooter: boolean;
  /** vslot30: заклинатель (0 нет, 1 да, 2 — cMan_ChPriest: «convertTimer == 0»). */ caster: number;
}

/** По касте 0…41; null — нет класса cMan_* (5 — cMitemObj; 9, 11, 12 — нет касты). */
export const CASTE_COMBAT: readonly (CasteCombat | null)[] = [
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 1 }, // 0 cMan_JudasPriest
  { fighter: true, meleeDelay: 20, shootDelay: 25, missile: 1, range: 7, shooter: true, caster: 0 }, // 1 cMan_Spearman
  { fighter: true, meleeDelay: 2, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 2 cMan_Jaguar
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 3 cMan_Shadow
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 4 cMan_Stonewarrior
  null, // 5
  { fighter: true, meleeDelay: 0, shootDelay: 3, missile: 0, range: 13, shooter: true, caster: 0 }, // 6 cMan_Archer
  { fighter: false, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 7 cMan_Governor
  { fighter: false, meleeDelay: 15, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 8 cMan_Builder
  null, // 9
  { fighter: true, meleeDelay: 12, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 10 cMan_Comm1
  null, // 11
  null, // 12
  { fighter: true, meleeDelay: 8, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 13 cMan_Cortes
  { fighter: false, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 14 cMan_Kezmuves
  { fighter: false, meleeDelay: 15, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 15 cMan_Farmer
  { fighter: true, meleeDelay: 0, shootDelay: 40, missile: 3, range: 18, shooter: true, caster: 0 }, // 16 cMan_Agyus
  { fighter: true, meleeDelay: 8, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 17 cMan_Lovas
  { fighter: true, meleeDelay: 0, shootDelay: 20, missile: 2, range: 12, shooter: true, caster: 0 }, // 18 cMan_Musketas
  { fighter: false, meleeDelay: 15, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 19 cMan_Woodc
  { fighter: false, meleeDelay: 15, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 20 cMan_Miner
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 1 }, // 21 cMan_JudasPriest2
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 1 }, // 22 cMan_JudasPriest3
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 1 }, // 23 cMan_JudasPriest4
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 1 }, // 24 cMan_JudasPriest5
  { fighter: false, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 25 cMan_Slave
  { fighter: true, meleeDelay: 12, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 26 cMan_Swordsman
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 2 }, // 27 cMan_ChPriest
  { fighter: false, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 28 cMan_Lama
  { fighter: true, meleeDelay: 10, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 29 cMan_MoJaguar
  { fighter: false, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 30 cMan_LamaDriver
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 31 cMan_Spy
  { fighter: false, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 32 cMan_Trader
  { fighter: true, meleeDelay: 9, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 33 cMan_Swordsman_Hero
  { fighter: true, meleeDelay: 6, shootDelay: 12, missile: 1, range: 12, shooter: true, caster: 0 }, // 34 cMan_Spearman_Hero
  { fighter: true, meleeDelay: 0, shootDelay: 9, missile: 0, range: 17, shooter: true, caster: 0 }, // 35 cMan_Archer_Hero
  { fighter: true, meleeDelay: 8, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 36 cMan_MainKnight
  { fighter: true, meleeDelay: 0, shootDelay: 18, missile: 2, range: 17, shooter: true, caster: 0 }, // 37 cMan_MainMusketeer
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 1 }, // 38 cMan_Vampire
  { fighter: true, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 1 }, // 39 cMan_BigVampire
  { fighter: true, meleeDelay: 0, shootDelay: 36, missile: 3, range: 19, shooter: true, caster: 0 }, // 40 cMan_Dragonkiller
  { fighter: false, meleeDelay: 0, shootDelay: 0, missile: 4, range: 0, shooter: false, caster: 0 }, // 41 cMan_Dog
];

/** Предел обзора (.data 0x84c8631, Man_UpdateVision 0x8093cd0). */
export const CAP_VISION = 20;
/** Флаг «ответный удар» guard (.data 0x84c76e2, консоль guard on|off; Man_TakeMeleeHit 0x8097860). */
export const GUARD_DEFAULT = 1;
/** Флаг усталости (.data 0x84c76e3, cMan::Process 0x80a0c60). */
export const TIRE_DEFAULT = 1;
