// М12 cMission_WallChecker (служебная), провинция 2 📖 formulas.md §2.12. Поле +0x3c «стена разрушена» — единственное
// поле подкласса в .tsg (Mission.extra[0]).
import { ACTIVE, COMPLETE, INITIALIZED, M, RESULT, setFlag } from '../handler.ts';
import { BASE, type MissionDescr } from './base.ts';

export const m12: MissionDescr = {
  ...BASE, no: M.wallChecker, province: 2, name: 'mission_name_12', objectives: 0, // число: провинция 2, целей нет
  initialize(c) { // 0x821ecc0: «перезарядка» после исхода (обработчик — в начале суток, если complete ≠ 0)
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, INITIALIZED, 1);
    setFlag(c.m, COMPLETE, RESULT.none);
  },
  start(c) { // 0x821ece0 (каждый вход в 2): active 1, complete 0
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, COMPLETE, RESULT.none);
    // TODO(В2): если +0x3c ≠ 0 — сразу FUN_08215c30 (стена разрушена без анимации: тайлы карты)
  },
  // 0x821ed80: TODO(В2): если +0x3c = 0 и тайл (0x28, 0x60) есть и его u16+2 & 0xfff = 0x19e → +0x3c := 1, complete 1
  check: () => RESULT.none,
  finish: () => {}, // 0x821ee50: active 0 (автомат)
  reset: c => { c.m.extra = c.m.extra.map(() => 0); }, // 0x821ee10
  objectivesButton: () => false,
  allows: () => true,
};
