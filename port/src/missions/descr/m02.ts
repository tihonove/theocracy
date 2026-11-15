// М2 Gardens of Death — cMission_VillageOfJaguar, провинция 26 (0x82186e0) 📖 formulas.md §2.2.
import { COMPLETE, M, RESULT } from '../handler.ts';
import { BASE, briefing, changeOwner, failOnLeave, noPlayerMen, openBuilding, outcomeText, player, startEarlyOrBriefed, type MissionDescr } from './base.ts';
import { targetsCheck, targetsObjective } from './targets.ts';

const JAGUAR_LAIR = 8; // число: байт 0x865a768 = таблица[8] (Jaguar Lair ❓)

export const m02: MissionDescr = {
  ...BASE, no: M.villageOfJaguar, province: 26, name: 'mission_name_02', // число: провинция миссии 2 (§1.1)
  initialize: c => briefing(c), // 0x8218780
  start: c => startEarlyOrBriefed(c), // 0x82187d0; TODO(В2): здания-цели (targets.ts)
  check: c => noPlayerMen(c) ? RESULT.fail : targetsCheck(c), // 0x8218960
  finish(c) { // 0x8218b40
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, true);
      openBuilding(c, JAGUAR_LAIR);
      // TODO(В2): Man_Die + Man_Vaporize всем живым одиночкам касты 2 племён 0…10 кроме 9 (списки +0x40bb0); герой каста
      // 0x21 игрока в (0xc2, 0x111), имя manname_hero10, предмет cMI_Axe_of_Nature; на землю в (0xcc, 0xff) cMI_Jaguar_Killer.
    } else outcomeText(c, true);
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x8218e90
  autoBattle: () => false,
  objective: (c, i) => targetsObjective(c, i),
};
