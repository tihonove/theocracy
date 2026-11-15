// М1 Mystery of Nine Hills — cMission_MountainVillage, провинция 19 (0x8217ef0) 📖 formulas.md §2.1; ✅ С12 enter-19-win.
import { COMPLETE, M, RESULT } from '../handler.ts';
import { BASE, briefing, changeOwner, failOnLeave, noPlayerMen, openBuilding, outcomeText, player, startEarlyOrBriefed, type MissionDescr } from './base.ts';
import { buildTargets, targetsCheck, targetsObjective } from './targets.ts';

const LLAMA_LAIR = 0xc; // число: байт 0x865a76c = таблица[0xc] (Llama Lair ✅ С12: globalTable[12] 0 → 1)

export const m01: MissionDescr = {
  ...BASE, no: M.mountainVillage, province: 19, name: 'mission_name_01', // число: провинция миссии 1 (§1.1)
  initialize: c => briefing(c), // 0x8217f90
  start(c) { // 0x8217fe0: окно s1/s0 (до списка ✅ С12), +0x24; здания-цели (флаг 2) → +0x3c, +0x54
    startEarlyOrBriefed(c);
    buildTargets(c);
  },
  // 0x8218170: нет живых игрока → 2 (без перекрытия успехом); захват зданий; +0x54 = 0 → 1
  check: c => noPlayerMen(c) ? RESULT.fail : targetsCheck(c),
  finish(c) { // 0x8218350
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, true);
      openBuilding(c, LLAMA_LAIR);
    } else outcomeText(c, true);
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x82184d0
  autoBattle: () => false,
  objective: (c, i) => targetsObjective(c, i),
};
