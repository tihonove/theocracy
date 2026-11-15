// М11 The Mountain Fortress — cMission_TheWall, провинция 2 📖 formulas.md §2.11.
import { COMPLETE, INITIALIZED, M, RESULT } from '../handler.ts';
import { BASE, activate, briefing, changeOwner, failOnLeave, noPlayerMen, outcomeText, player, showInfo, textKey, type MissionDescr } from './base.ts';
import { targetsLeft } from './targets.ts';

export const m11: MissionDescr = {
  ...BASE, no: M.theWall, province: 2, name: 'mission_name_11', objectives: 3, // число: провинция 2, три цели (§2.11)
  initialize: c => briefing(c), // 0x821daa0 → Activate(1) 0x821da50
  start(c) { // 0x821dac0
    if (c.m.flags[INITIALIZED] === 0) activate(c); // «Ezt egy kicsit elsietted» — Activate(0): без окна, initialized := 1
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    // TODO(В2): misi011.man (племя 0 — литерал): лучники 5 в (72,308) и 6 в (83,310), мечники 3 в (74,303); герой каста 0x23
    // игрока в (0x47, 0x13a), имя 0x11, cMI_Snake_Bow; здания с флагом 2 (targets.ts); отмеченные люди (man+0x28 & 1)
    // племён 0…10 кроме игрока и 9 → sub.marked (+0x70).
  },
  check(c) { // 0x821e130: initialized = 0 → 2; нет живых → 2 (продолжает); стена; захват; +0x54 = 0 и +0x70 = 0 → 1
    if (c.m.flags[INITIALIZED] === 0) return RESULT.fail;
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    // TODO(В2): стена — тайлы (0x27,99), (0x26,100), (0x27,100), (0x27,101), человек с cMI_Symbol_of_Power → cWallDestruct, +0x7c := 1
    if (targetsLeft(c) === 0 && c.live.sub.marked === 0) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821e730
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, false);
      // TODO(В2): на землю cMI_Axe_of_Flame в (0xa4, 0x98)
    } else if (c.m.flags[INITIALIZED] !== 0) outcomeText(c, false);
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x821e950
  reset: c => { c.live.sub = {}; }, // 0x821e570
  autoBattle: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective(c, i) {
    if (i === 0) return { text: 'mission11_obj_0', done: c.live.sub.wallDown === 1 };
    if (i === 1) return { text: 'mission11_obj_1', done: c.live.sub.marked === 0 };
    if (i === 2) return { text: 'mission11_obj_2', done: targetsLeft(c) === 0 }; // число: третья цель
    return null;
  },
};
