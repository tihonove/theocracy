// М3 Hands of the Snake — cMission_Scroll, провинция 28 📖 formulas.md §2.3.
import { M, RESULT, COMPLETE } from '../handler.ts';
import { BASE, activate, failOnLeave, noPlayerMen, outcomeText, showInfo, textKey, type MissionDescr } from './base.ts';

export const m03: MissionDescr = {
  ...BASE, no: M.scroll, province: 28, name: 'mission_name_03', // число: провинция миссии 3 (§1.1)
  initialize(c) { // 0x8219100 (в день срока, после ролика scroll.mpg)
    activate(c);
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    // TODO(В2): ManCfg_PlaceMen(misi003.man, prov 28) — 38 человек племени 5; затем FUN_081fa470(realm, prov28, 0,0,1) —
    // игрока принудительно вводят в 28 (вход ⇒ Start). Нужны расстановка людей и «вход по требованию» (formulas §8 п. 12).
  },
  // 0x8219240: TODO(В2): вор — prov vslot +0xe4 (путь[0], каста 0x1f, племя 5), +0x44 = 1, +0x48 = 0
  start: () => {},
  // 0x8219320: нет живых игрока → 2 и возврат; TODO(В2): вор (мёртв/призрак → 1; путь 34 точки; дошёл — 2)
  check: c => noPlayerMen(c) ? RESULT.fail : RESULT.none,
  finish(c) { // 0x82195c0
    outcomeText(c, false);
    if (c.m.flags[COMPLETE] === RESULT.success) {
      // TODO(В2): Man_Die + Man_Vaporize невидимых игроку врагов (племена 0…10 кроме игрока и 9); герой каста 0x22 в
      // (154,239), имя 3, cMI_Dragon_Ring, cMI_Shield_of_Fire; Province_AddStock(prov, 6, SUV_SCROLL_JEWEL, 1).
    }
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x82199c0
  reset: c => { c.live.sub = {}; }, // 0x8219500: вор 0, «жив» 1, точка 0
  autoBattle: () => false,
  surrender: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective: (c, i) => i === 0 ? { text: 'mission03_obj_0', done: c.live.sub.thiefAlive === 0 } : null,
};
