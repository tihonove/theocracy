// М1 Mystery of Nine Hills — cMission_MountainVillage, провинция 19 (0x8217ef0) 📖 formulas.md §2.1.
import { COMPLETE, M, RESULT } from '../handler.ts';
import { BASE, briefing, changeOwner, failOnLeave, noPlayerMen, openBuilding, outcomeText, player, startEarlyOrBriefed, type MissionDescr } from './base.ts';
import { targetsCheck, targetsObjective } from './targets.ts';

const LLAMA_LAIR = 0xc; // число: байт 0x865a76c = таблица[0xc] (Llama Lair ❓ по тексту)

export const m01: MissionDescr = {
  ...BASE, no: M.mountainVillage, province: 19, name: 'mission_name_01', // число: провинция миссии 1 (§1.1)
  initialize: c => briefing(c), // 0x8217f90
  // 0x8217fe0: +0x24 := prov; TODO(В2): список зданий-целей (здания с флагом bld+0xc & 2) → sub.targets, +0x54 = их число
  start: c => startEarlyOrBriefed(c),
  // 0x8218170: нет живых игрока → 2 (без перекрытия успехом); захват зданий (TODO(В2): Building.tribe = игрок → флаг снят);
  // +0x54 = 0 → 1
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
