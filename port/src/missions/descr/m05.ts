// М5 Sons of Blood — cMission_Vampire, провинция 23 📖 formulas.md §2.5.
import { ACTIVE, COMPLETE, INITIALIZED, M, RESULT, setFlag } from '../handler.ts';
import { BASE, changeOwner, failOnLeave, noPlayerMen, outcomeText, player, showInfo, textKey, type MissionDescr } from './base.ts';
import { targetsLeft } from './targets.ts';

export const m05: MissionDescr = {
  ...BASE, no: M.vampire, province: 23, name: 'mission_name_05', objectives: 2, // число: провинция 23, две цели (§2.5)
  initialize(c) { // 0x821a6a0: только active 1, initialized 1, без окна (каждые сутки, пока active = 0 и complete = 0)
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, INITIALIZED, 1);
    c.ctx.emit({ type: 'missionStarted', mission: c.n, province: c.prov, early: false });
  },
  start(c) { // 0x821a6c0 (каждый вход): окно s0 при каждом входе
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    // TODO(В2): счётчики 0; здания с флагом 2 → список (targets.ts); король = Province_FindMissionMan(prov, маска 3) 0x8211e10
    // → sub.king; ManCfg_PlaceMen(misi005.man, prov, список +0x58) — 20 человек племени 0 → sub.placed (+0x70).
  },
  check(c) { // 0x821a910: нет живых → 2; захват зданий; +0x54 ≠ 0 → возврат; король мёртв/нет → 1 (перекрывает)
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    const left = targetsLeft(c);
    if (left !== 0) return r; // TODO(В2): список зданий (пока не построен — цель не выполнена)
    if (c.live.sub.kingAlive !== 1) r = RESULT.success; // TODO(В2): «король» — человек с man+0x28 & 3
    return r;
  },
  finish(c) { // 0x821ac10
    if (c.m.flags[COMPLETE] === RESULT.success) {
      // TODO(В2): Man_Die (без Vaporize) всем живым племён 0…10 кроме игрока и 9
      changeOwner(c, c.prov, player(c));
      // TODO(В2): на землю в (150,150) cMI_Heavens_Blade, cMI_Shield_of_Protection, cMI_Symbol_of_Magic;
      // Province_AddStock(prov, 6, SUV_VAMPIRE_JEWEL, 1)
    }
    outcomeText(c, false);
    c.live.sub = {};
  },
  onLeave: failOnLeave, // 0x821b050
  reset: c => { c.live.sub = {}; }, // 0x821aaa0
  autoBattle: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective(c, i) { // mission05_obj_0: +0x70 = 0 (число поставленных — не убывает, галочки нет 📖); obj_1: +0x54 = 0
    if (i === 0) return { text: 'mission05_obj_0', done: c.live.sub.placed === 0 };
    if (i === 1) return { text: 'mission05_obj_1', done: targetsLeft(c) === 0 };
    return null;
  },
};
