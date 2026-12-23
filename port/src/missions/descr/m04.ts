// М4 The Unexpected Attack — cMission_Scroll_lost, провинция 28 📖 formulas.md §2.4.
import { rndScaled, type ManList } from '../../core/index.ts';
import { ACTIVE, COMPLETE, M, RESULT, TRIBES, owns, setFlag } from '../handler.ts';
import { newRealmUnit } from '../spain.ts';
import { aliveOf, tribesExcept } from '../people.ts';
import { CASTE, ITEM, manCfgIntoList, placeHero } from '../body.ts';
import { BASE, activate, forceEnter, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MCtx, type MissionDescr } from './base.ts';

const GREAT_TRIBES = 8; // число: племена 0…7 (сумма живых в Check 0x8219f90)
const NOT_COUNTED = 9; // число: племя 9 не считается (галочка 0x821a0b0)
const ATTACKER = 5; // число: Teotitlan — племя отряда нападения (Initialize 0x8219db0)
const HERO = { x: 217, y: 184 }; // число: герой каста 0x23 в (217,184), имя не задаётся (Finish 0x821a110)

/** Нападение (cMission_Scroll_lost::vslot5 0x8219db0): отряд Realm FUN_0812aaa0(племя 5, cUCMDWait), направление +0x44 = 4
 *  («любое»), люди misi004 (ManCfg_PlacementIntoArmy) и cProvince::EnterUnit (vslot4 0x81cfdb0): направление 4 — случайная
 *  свободная точка входа (⌊Rnd·свободных⌋), нет свободных — случайная из всех (тот же разбор, что src/realm/enter.ts
 *  enterPosition) 📖. Люди уходят в точку входа, а пустой отряд остаётся в коллекции: следующий суточный кадр
 *  (RealmUnit_FeedDays 0x812bcb0 — сообщение 0xf «караван умер от голода», cUCMDDie; FUN_0812cc00 — «kikikiki», 0) его удаляет
 *  ✅ m4, b-m4 (stages/91-tails/out/research.md, «А»). Возврат — число людей. */
function attack(c: MCtx): number {
  newRealmUnit(c.s, ATTACKER, { cls: 'cUCMDWait', unk14: 1, unk4: 0, unk10: 0 }); // число: ctor cUCMDWait — активна, цели нет
  const list: ManList = { groups: [], singles: [] };
  const n = manCfgIntoList(c, list);
  const eps = province(c).enterPositions;
  if (!eps.length) { c.ctx.emit({ type: 'missionWarning', mission: c.n, text: "cProvince::EnterUnit : There's no enter-position on this province" }); return n; }
  const empty = (k: number) => !eps[k].men.groups.length && !eps[k].men.singles.length;
  const free = eps.map((_, k) => k).filter(empty);
  const at = free.length ? free[rndScaled(c.ctx.rng, free.length)] : Math.min(eps.length - 1, rndScaled(c.ctx.rng, eps.length));
  eps[at].men.groups.push(...list.groups);
  eps[at].men.singles.push(...list.singles);
  return n;
}

export const m04: MissionDescr = {
  ...BASE, no: M.scrollLost, province: 28, name: 'mission_name_04', // число: провинция миссии 4 (§1.1)
  initialize(c) { // 0x8219db0
    activate(c);
    if (owns(c.s, c.prov)) {
      showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
      attack(c); // 186 человек племени 5 у точки входа, 1 Rnd
      forceEnter(c, c.prov); // FUN_081fa470 — принудительный вход
    } else setFlag(c.m, ACTIVE, 0); // миссия молча гаснет, complete остаётся 0
  },
  start: () => {}, // 0x8219f60: +0x24
  check(c) { // 0x8219f90: нет живых игрока → 2; живых племён 0…7 кроме игрока = 0 → 1 (перекрывает)
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    if (aliveOf(province(c), tribesExcept(GREAT_TRIBES, player(c))) === 0) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821a110: успех — окно e0, герой-лучник с cMI_Mask_of_Death; провинция не меняется
    outcomeText(c, false);
    if (c.m.flags[COMPLETE] === RESULT.success) placeHero(c, c.prov, CASTE.archerHero, HERO.x, HERO.y, 0, [ITEM.Mask_of_Death]);
  },
  autoBattle: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  // 0x821a0b0: живые племён 0…10 кроме 9, включая игрока (ошибка игры — галочки нет, пока у игрока есть люди) 📖
  objective: (c, i) => i === 0 ? { text: 'mission04_obj_0', done: aliveOf(province(c), tribesExcept(TRIBES, NOT_COUNTED)) === 0 } : null,
};
