// М8 Violated Concordance — cMission_TwoRings, провинция 11 📖 formulas.md §2.8.
import { ACTIVE, COMPLETE, INITIALIZED, M, RESULT, setFlag } from '../handler.ts';
import { BASE, changeOwner, noPlayerMen, outcomeText, player, showInfo, textKey, type MissionDescr } from './base.ts';

export const m08: MissionDescr = {
  ...BASE, no: M.twoRings, province: 11, name: 'mission_name_08', // число: провинция миссии 8 (§1.1)
  initialize(c) { // 0x821c5c0: active 1, initialized 1, брифинга нет (с первых суток ✅)
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, INITIALIZED, 1);
    c.ctx.emit({ type: 'missionStarted', mission: c.n, province: c.prov, early: false });
  },
  start(c) { // 0x821c5e0: текст всегда s0
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    // TODO(В2): +0x3c := последнее здание с флагом 2 (cBld_Ring); расстановка misi008.man — 60 человек племени 7;
    // на землю cMI_RingPiece1 в (0x8f, 0xca) и cMI_RingPiece2 в (199, 0x162).
  },
  check(c) { // 0x821c7d0: нет живых → 2; cBld_Ring+0x178 ≠ 0 → 1 (перекрывает) — TODO(В2): флаг дома колец
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    if (c.live.sub.ringsJoined === 1) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821c920 (успех — ролик tworings.mpg)
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, false);
      // TODO(В2): герой каста 0x22 в (0x33, 0x86), имя 5, cMI_Earring_of_Shielding, cMI_Spears_of_Piercing; на землю в
      // (0x8e, 0xa2) cMI_Head_Cutter_Axe и cMI_Axitars_Blade; гибнут все живые испанцы провинции (ManList_KillAll +0x40cb8).
    } else outcomeText(c, false);
  },
  reset: c => { c.live.sub = {}; }, // 0x821c840
  autoBattle: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective: (c, i) => i === 0 ? { text: 'mission08_obj_0', done: c.m.flags[COMPLETE] === RESULT.success } : null,
};
