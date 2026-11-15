// М2 Gardens of Death — cMission_VillageOfJaguar, провинция 26 (0x82186e0) 📖 formulas.md §2.2.
import { COMPLETE, M, RESULT, TRIBES } from '../handler.ts';
import { alive } from '../people.ts';
import { CASTE, ITEM, dropItem, killMan, placeHero } from '../body.ts';
import { BASE, briefing, changeOwner, failOnLeave, noPlayerMen, openBuilding, outcomeText, player, province, startEarlyOrBriefed, type MissionDescr } from './base.ts';
import { buildTargets, targetsCheck, targetsObjective } from './targets.ts';

const JAGUAR_LAIR = 8; // число: байт 0x865a768 = таблица[8] (Jaguar Lair ❓)
const NOT_COUNTED = 9; // число: племя 9 пропускается (Finish 0x8218b40)
const HERO = { x: 0xc2, y: 0x111, id: 10 }; // число: герой — клетка (0xc2, 0x111), имя manname_hero10 (0x8218ca1…)
const KILLER_AT = { x: 0xcc, y: 0xff }; // число: cMI_Jaguar_Killer на землю (0x8218dab)

export const m02: MissionDescr = {
  ...BASE, no: M.villageOfJaguar, province: 26, name: 'mission_name_02', // число: провинция миссии 2 (§1.1)
  initialize: c => briefing(c), // 0x8218780
  start(c) { startEarlyOrBriefed(c); buildTargets(c); }, // 0x82187d0 — как М1
  check: c => noPlayerMen(c) ? RESULT.fail : targetsCheck(c), // 0x8218960
  finish(c) { // 0x8218b40
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, true);
      openBuilding(c, JAGUAR_LAIR);
      // Man_Die + Man_Vaporize: живые одиночки касты 2 (ягуары ❓) племён 0…10, кроме 9 (списки одиночек +0x40bb0)
      const p = province(c);
      for (let t = 0; t < Math.min(TRIBES, p.men.length); t++) {
        if (t === NOT_COUNTED) continue;
        for (const m of [...p.men[t].singles]) if (m.casteField === CASTE.jaguar && alive(m)) killMan(c, c.prov, m, true);
      }
      placeHero(c, c.prov, CASTE.swordHero, HERO.x, HERO.y, HERO.id, [ITEM.Axe_of_Nature]);
      dropItem(c, c.prov, KILLER_AT.x, KILLER_AT.y, ITEM.Jaguar_Killer);
    } else outcomeText(c, true);
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x8218e90
  autoBattle: () => false,
  objective: (c, i) => targetsObjective(c, i),
};
