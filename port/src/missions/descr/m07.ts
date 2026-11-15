// М7 Arrows of Thunder — cMission_HeavyArmory, провинция 5 📖 formulas.md §2.7.
import { COMPLETE, M, RESULT } from '../handler.ts';
import { BASE, briefing, changeOwner, failOnLeave, noPlayerMen, openBuilding, outcomeText, player, startEarlyOrBriefed, type MissionDescr } from './base.ts';
import { buildTargets, captureTargets, targetsLeft, targetsObjective } from './targets.ts';

const ARMOURY = 6; // число: байт 0x865a766 = таблица[6] (Armoury ❓)

export const m07: MissionDescr = {
  ...BASE, no: M.heavyArmory, province: 5, name: 'mission_name_07', // число: провинция миссии 7 (§1.1)
  initialize: c => briefing(c), // 0x821be10
  start(c) { startEarlyOrBriefed(c); buildTargets(c); }, // 0x821be60 — как М1
  check(c) { // 0x821bfc0: нет живых → 2; захват зданий; +0x54 = 0 → 1 (перекрывает провал)
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    captureTargets(c);
    if (targetsLeft(c) === 0) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821c190 (успех — ролик armory.mpg; порт роликов не играет)
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, true);
      openBuilding(c, ARMOURY);
    } else outcomeText(c, true);
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x821c350
  autoBattle: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective: (c, i) => targetsObjective(c, i),
};
