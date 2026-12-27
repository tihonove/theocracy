// «Разрушить» постройку — bld vslot +0xf4 (vslot59) оригинала. Общее для Realm и боя (Province_ChangeOwner к испанцам), входа в
// провинцию испанцев (cProvince::vslot1) и миссий (cMissionTimer_Dragon1::Fire) — поэтому в ядре. Все места вызова и записи
// эталона — stages/93-spain-ruins/out/research.md.
//
// База cBuilding::vslot59 0x81b8600 📖 ✅ (этап 93: enter, enter-men, capture, capture-pop, dragon): underConstruction 1, снос 0,
// стадия 3; по каждому ресурсу — запас 0 и needLeft := min(needLeft, цена·70/100) (цена +0x15c — buildcost.ts); текущая единица
// стройки (constructResource, constructTicksLeft) не трогается; люди ВНУТРИ погибают (Man_Die, пока menInside ≠ 0); работники,
// приписанные к постройке, сняты с работы (cProvince::vslot61), Man_GoToWork(0), сидящему в другой постройке — приказ «выйти».
// У 13 классов vslot59 пустой — `{ return; }` 📖 (декомпилят work/1-code-map/decomp/theocracy.real/<класс>.c):
// cBld_Tent, cBld_RoadStone (типы RoadStone_N/S/W/E), cBld_Mhut1…4, cBld_Oracle, cBld_Ring, cBld_Monsta, cBld_Vampire,
// cBld_JadeMine, cBld_GoldMine, cBld_Quarry — они остаются как были ✅ (все 16 типов — сцена enter этапа 93; Quarry — lose-spain
// этапа 28). Картинки этих типов есть только для стадий 0 (шахты — 0…2): стадия 3 дала бы постройку без картинки — чёрный след
// (замечание 59, этап 92).
import { BUILDING_TYPES } from '@loaders/formats/savestate/building.ts';
import { costOf } from './buildcost.ts';
import type { Params } from './params/index.ts';
import { clearPlaces } from './man.ts';
import { menOf } from './query.ts';
import type { Building, Man, Province } from './save/index.ts';

/** Стадия картинки «развалины» (cBuilding::vslot59 ставит 3). */
export const RUIN_STAGE = 3; // число: cBuilding::vslot59 0x81b8600

/** Типы, у которых vslot59 пустой (классы выше; RoadStone — четыре типа одного класса). */
export const NO_RUIN_TYPE_NAMES = ['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Mhut1', 'Mhut2', 'Mhut3', 'Mhut4',
  'Oracle', 'Ring', 'Monsta', 'Vampire', 'JadeMine', 'GoldMine', 'Quarry'] as const;
const NO_RUIN = new Set<number>(NO_RUIN_TYPE_NAMES.map(n => BUILDING_TYPES.indexOf(n)));

/** У типа свой пустой vslot59 — «разрушить» ничего не делает. */
export const ruinsNothing = (type: number): boolean => NO_RUIN.has(type);

const LEFT_PCT = 70; // число: 0x46 — needLeft не больше 70 % цены (cBuilding::vslot59)
const PCT = 100; // число: проценты
const SPAIN = 6; // число: испанцы (cProvince::vslot1: владелец +0x40aae = 6)
const LEFT_BUILDING = 2, VOID_POS = 0xffff, POS_HIGH = 0xf0; // число: voidPosReason 2 «вышел из постройки», место (−1, −1), +0xf8 без подклетки
const DYING = 2, GHOST = 10; // число: cMan.doing — умирает, призрак
const SLAVE = 25, NO_LOAD_SHAPE = 0xff; // число: каста раба; +0xb1 «чем нагружен» — ничем (cMan_Slave::vslot61)
const alive = (m: Man): boolean => m.cur[0] > 0 && m.doing !== DYING && m.doing !== GHOST;

/** Что делает с людьми постройки модуль, ведущий провинцию (бой, миссии). Нет — ядро само, без карты (закрытая провинция, вход). */
export interface RuinMen {
  /** Man_Die 0x8098980 — человек внутри. */
  die?(m: Man): void;
  /** Снятый с работы (workBuilding и назначение уже сброшены): Man_GoToWork(0); в другой постройке — приказ «выйти» 📖. */
  offWork?(m: Man): void;
}

/** bld vslot +0xf4 (vslot59) постройки `b` провинции `p`; true — постройка разрушена (у типов с пустым vslot59 — false, ничего). */
export function ruinBuilding(p: Province, b: Building, params: Params, men: RuinMen = {}): boolean {
  if (ruinsNothing(b.type)) return false;
  b.underConstruction = 1;
  b.unkB9 = 0;
  b.stage = RUIN_STAGE;
  b.stock = b.stock.map(() => 0);
  const cost = costOf(b.type, params);
  b.needLeft = b.needLeft.map((n, r) => Math.min(n, Math.trunc((cost[r] * LEFT_PCT) / PCT)));
  if (p.men.some(l => l && menOf(l).some(m => m.building === b.index))) dieInside(p, b, men);
  b.workers = []; b.menInside = 0;
  // работники — одиночки племени постройки, приписанные к ней
  for (const m of [...(p.men[b.tribe]?.singles ?? [])]) {
    if (m.workBuilding !== b.index) continue;
    if (b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;
    m.workBuilding = 0;
    if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;
    men.offWork?.(m);
  }
  return true;
}

/** Люди внутри — по порядку слотов постройки (+0x94), Man_Die каждому; мёртвые (призраки) просто больше не внутри. */
function dieInside(p: Province, b: Building, men: RuinMen): void {
  const inside = p.men.flatMap(l => (l ? menOf(l) : [])).filter(m => m.building === b.index);
  const slot = (m: Man): number => { const i = b.workers.indexOf(m.index); return i < 0 ? b.workers.length : i; };
  for (const m of inside.sort((x, y) => slot(x) - slot(y))) {
    if (alive(m)) {
      if (men.die) men.die(m); else dieOffMap(p, m);
    }
    m.building = 0;
  }
}

/** Man_Die 0x8098980 человеку без карты провинции 📖: hp 0, призрак, с работы снят (FUN_080974d0); сидевший в постройке — «вышел из
 *  неё» (Man_Vaporize → prov vslot36 0x81d2ca0 вне реального режима: +0xfc 2, +0x100 постройка, места нет) ✅ human (этап 104);
 *  слот постройки освобождает вызывающий; предметы не падают ❓. Остаётся в
 *  списке — убирает вызывающий (закрытая провинция) или кадры боя (открытая). */
export function dieOffMap(p: Province, m: Man): void {
  m.cur[0] = 0; m.doing = GHOST;
  if (m.building) { m.voidPosReason = LEFT_BUILDING; m.unk100 = m.building; m.x = VOID_POS; m.y = VOID_POS; m.unkF8 &= POS_HIGH; }
  const l = p.men[m.tribe], g = l?.groups.find(x => x.members.includes(m)); // член отряда — в конец одиночек (0x80a7870) 📖
  if (l && g) { clearPlaces(g.leader, m); g.members = g.members.filter(x => x !== m); l.singles.push(m); }
  const w = p.buildings.find(x => x.index === m.workBuilding);
  if (w && w.assignedMen[m.caste] > 0) w.assignedMen[m.caste]--;
  if (m.workBuilding) m.workBuilding = 0;
}

/** Вход в провинцию испанцев (cProvince::vslot1 0x81c81d0, `cProvince.c` 19004…19015: владелец 6 — после Place построек, до
 *  Building_FindNearestSources и ИИ) — vslot59 каждой постройке, при каждом входе ✅ сцена enter этапа 93. */
export function ruinOnEnter(p: Province, params: Params): void {
  if (p.owner === SPAIN) for (const b of p.buildings) ruinBuilding(p, b, params);
}
