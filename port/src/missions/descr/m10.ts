// М10 Guardians of Time — cMission_Josda, провинция 38 📖 formulas.md §2.10.
import { ACTIVE, COMPLETE, IZTAHUACAN, M, RESULT, TRIBES, owns, setFlag } from '../handler.ts';
import { addMana, aliveOf, tribesExcept } from '../people.ts';
import { BASE, activate, changeOwner, forceEnter, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MissionDescr } from './base.ts';
import { CASTE, ITEM, placeHero, placeManCfg } from '../body.ts';

const SOUL = 4; // число: Tribe_AddMana(игрок, SUV_JOSDA_MANA, 4) 0x821d480 — сфера 4 (Soul; порядок сфер mana.md)
const NOT_COUNTED = 9; // число: племя 9 в подсчёте врагов не участвует (Check 0x821d200)
const HERO = { x: 0x8b, y: 0x11c, id: 8 }; // число: герой каста 0x22 в (0x8b, 0x11c), имя 8 (Finish 0x821d480)

export const m10: MissionDescr = {
  ...BASE, no: M.josda, province: 38, name: 'mission_name_10', // число: провинция миссии 10 (§1.1)
  initialize(c) { // 0x821d050 (на дате)
    activate(c);
    if (owns(c.s, c.prov)) {
      // расстановка misi010.man (племя 4: 2 группы, герой-лучник) и FUN_081fa470(realm, prov38, {0,0,1}) — игрока сразу
      // переносит в 38 ❓ (как автовход М3 ✅ С2)
      placeManCfg(c, c.prov);
      forceEnter(c, c.prov);
    } else {
      changeOwner(c, c.prov, IZTAHUACAN);
      setFlag(c.m, ACTIVE, 0);
      setFlag(c.m, COMPLETE, RESULT.fail); // Finish не выполнится — текста нет ❓
      c.ctx.emit({ type: 'missionResult', mission: c.n, result: RESULT.fail, silent: true });
    }
  },
  start: c => showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false)), // 0x821d1a0
  check(c) { // 0x821d200: нет живых игрока → 2 и возврат; живые всех племён 0…10 кроме игрока и 9 = 0 → 1
    if (noPlayerMen(c)) return RESULT.fail;
    const enemies = aliveOf(province(c), tribesExcept(TRIBES, player(c), NOT_COUNTED));
    c.live.sub.enemies = enemies;
    return enemies === 0 ? RESULT.success : RESULT.none;
  },
  finish(c) { // 0x821d480
    outcomeText(c, false);
    if (c.m.flags[COMPLETE] === RESULT.success) {
      placeHero(c, c.prov, CASTE.spearHero, HERO.x, HERO.y, HERO.id, [ITEM.Flame_Spears, ITEM.Ghost_Shield]);
      const t = c.s.save.game.tribes[player(c)];
      if (t) addMana(t, c.P.SUV_JOSDA_MANA, SOUL, c.P);
      // владелец не меняется
    } else changeOwner(c, c.prov, IZTAHUACAN);
  },
  reset: c => { c.live.sub = {}; }, // 0x821d3d0
  autoBattle: () => false,
  objective: (c, i) => i === 0 ? { text: 'mission10_obj_0', done: (c.live.sub.enemies ?? 0) === 0 } : null,
};
