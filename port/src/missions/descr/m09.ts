// М9 Defend the province — cMission_Josda_Pre, провинция 38 📖 formulas.md §2.9.
import { COMPLETE, M, RESULT, setFlag } from '../handler.ts';
import { BASE, briefing, changeOwner, player, showInfo, textKey, type MissionDescr } from './base.ts';

export const m09: MissionDescr = {
  ...BASE, no: M.josdaPre, province: 38, name: 'mission_name_09', objectives: 0, // число: провинция миссии 9, целей нет
  initialize: c => briefing(c, textKey(c.n, 'text_i', false)), // 0x821ce10
  start(c) { // 0x821ce60 (при любом входе в 38, пока в списке): провинция даром, сразу успех
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    // Province_ResetBattle(prov) 0x81d7e10: +0x40e7c, +0x40a4c, +0x40a9c := 0, +0x40aa0 := DAT_084c80c4 — полей нет в .tsg и
    // в порте (бой этапа 8 их не держит) ❓: событие
    c.ctx.emit({ type: 'provinceBattleReset', province: c.prov });
    changeOwner(c, c.prov, player(c), false); // Province_ChangeOwner(prov, игрок, 0) — провинция даром 📖 §2.9
    setFlag(c.m, COMPLETE, RESULT.success);
  },
  check: c => c.m.flags[COMPLETE],
  finish(c) { // 0x821cf30: сообщение панели «Go to the realm map and back, to build.»; active 0 (автомат)
    c.ctx.emit({ type: 'missionMessage', mission: c.n, key: 'mission09_msg_epites' });
  },
  // слот 12 (+0x38): провал молча — complete := 2 (Finish не сработает: finished = 1) 📖 §2.9
  forceFail(c) {
    setFlag(c.m, COMPLETE, RESULT.fail);
    c.ctx.emit({ type: 'missionResult', mission: c.n, result: RESULT.fail, silent: true });
  },
  autoBattle: () => true,
};
