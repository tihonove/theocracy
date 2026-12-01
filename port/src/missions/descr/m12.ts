// М12 cMission_WallChecker (служебная), провинция 2 📖 formulas.md §2.12. Поле +0x3c «стена разрушена» — единственное
// поле подкласса в .tsg (Mission.extra[0]).
import { ACTIVE, COMPLETE, INITIALIZED, M, RESULT, setFlag } from '../handler.ts';
import { BASE, type MCtx, type MissionDescr } from './base.ts';
import { wallDown } from './m11.ts';
import { mapEditsOf } from '../../core/index.ts';

const WALL_TILE = { x: 0x28, y: 0x60 }; // число: тайл (0x28, 0x60) (Check 0x821ed80; в missions.md ошибочно (0x58, 0x60))
const OPEN_TILE = 0x19e; // число: номер тайла прохода (FUN_08215c30)
const TILE_MASK = 0xfff; // число: u16 +2 & 0xfff — номер тайла

/** Тайл (0x28, 0x60) = 0x19e — по карте открытой провинции: файл карты (World.terrain) с правками FUN_08215c30
 *  (core/mapedit.ts; нет карты — только правки). */
function wallOpen(c: MCtx): boolean {
  const e = mapEditsOf(c.s, c.prov).filter(x => x.x === WALL_TILE.x && x.y === WALL_TILE.y).pop();
  if (e) return (e.tile & TILE_MASK) === OPEN_TILE;
  const t = c.ctx.terrain?.(c.prov);
  if (!t || WALL_TILE.x >= t.w + (WALL_TILE.y & 1) || WALL_TILE.y >= t.h) return false;
  return (t.tiles[t.w * WALL_TILE.y + WALL_TILE.x + (WALL_TILE.y >> 1)] & TILE_MASK) === OPEN_TILE;
}

export const m12: MissionDescr = {
  ...BASE, no: M.wallChecker, province: 2, name: 'mission_name_12', objectives: 0, // число: провинция 2, целей нет
  initialize(c) { // 0x821ecc0: «перезарядка» после исхода (обработчик — в начале суток, если complete ≠ 0)
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, INITIALIZED, 1);
    setFlag(c.m, COMPLETE, RESULT.none);
  },
  start(c) { // 0x821ece0 (каждый вход в 2): active 1, complete 0; +0x3c ≠ 0 — сразу FUN_08215c30 (стена без анимации)
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, COMPLETE, RESULT.none);
    if (c.m.extra[0]) wallDown(c, c.prov, false);
  },
  check(c) { // 0x821ed80: +0x3c = 0 и тайл (0x28, 0x60) = 0x19e → +0x3c := 1, complete 1
    if (!c.m.extra[0] && wallOpen(c)) { c.m.extra[0] = 1; return RESULT.success; }
    return RESULT.none;
  },
  finish: () => {}, // 0x821ee50: active 0 (автомат)
  reset: c => { c.m.extra = c.m.extra.map(() => 0); }, // 0x821ee10
  objectivesButton: () => false,
  allows: () => true,
};
