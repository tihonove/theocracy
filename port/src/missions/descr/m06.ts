// М6 Rise of the Beast — cMission_Dragon, провинция 43 📖 formulas.md §2.6.
import { COMPLETE, M, RESULT, setFlag } from '../handler.ts';
import { BASE, briefing, changeOwner, noPlayerMen, outcomeText, player, textKey, type MissionDescr } from './base.ts';

export const m06: MissionDescr = {
  ...BASE, no: M.dragon, province: 43, name: 'mission_name_06', // число: провинция миссии 6 (§1.1)
  initialize: c => briefing(c, textKey(c.n, 'text_s', false)), // 0x821b340 (после ролика dragon.mpg)
  // 0x821b390: TODO(В2): пещера = последнее здание с флагом 2; +0x44 = 1; новый cDragon в клетке (35,35), prov vslot +0x9c
  start: c => { c.live.sub.ringOut = 1; },
  check(c) { // 0x821b490: нет живых → 2; +0x44 = 0 → 1 (перекрывает); TODO(В2): кольцо в пещере (cBld_Monsta+0x178) → дракон в пещеру, +0x44 := 0
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    if (c.live.sub.ringOut === 0) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821b840
    outcomeText(c, false);
    if (c.m.flags[COMPLETE] === RESULT.success) {
      // TODO(В2): на землю cMI_Earring_of_Life (154,198), cMI_Medalion_of_Antimagic (155,203), cMI_Mask_of_Protection (157,207),
      // cMI_Ring_of_Fire (155,198), cMI_Falcon_Blade (155,198)
      changeOwner(c, c.prov, player(c));
      } else {
      // провал не кончает миссию: complete := 0, отсчёт заново, finished остаётся 0, active 1 — следующий вход — новый Start
      setFlag(c.m, COMPLETE, RESULT.none);
      c.live.endDelay = c.P.MISSION_END_SHOW_DELAY;
      // TODO(В2): prov+0x40aad := 1 — игрока выбрасывает на Realm (выход из провинции по требованию миссии)
      return 'continue'; // «Dragon Mission not stopped.» — без базы Finish: finished остаётся 0, active 1
    }
    return undefined;
  },
  reset: c => { c.live.sub = {}; }, // 0x821b770 (дракон удаляется)
  autoBattle: () => true,
  objective: (c, i) => i === 0 ? { text: 'mission06_obj_0', done: c.live.sub.ringOut === 0 } : null,
};
