// М5 Sons of Blood — cMission_Vampire, провинция 23 📖 formulas.md §2.5; ✅ С7 enter-23, С13 enter-23-win (окно s0 до
// расстановки; король — man+0x28 & 3; misi005 — 20 человек племени 0 = игрок в клетки файла; успех — 23 игроку,
// SUV_VAMPIRE_JEWEL в казну, 3 предмета у (150,150)).
import { COMPLETE, M, RESULT, TRIBES } from '../handler.ts';
import { alive } from '../people.ts';
import { ITEM, addJewels, dropItem, findMissionMan, killMan, manByIndex, menIn, placeManCfg } from '../body.ts';
import { ACTIVE, INITIALIZED, setFlag } from '../handler.ts';
import { BASE, changeOwner, failOnLeave, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MissionDescr } from './base.ts';
import { buildTargets, captureTargets, targetsLeft } from './targets.ts';

const KING_MASK = 3; // число: Province_FindMissionMan(prov, маска 3) — «король» (man+0x28 & 3; BigVampire в init.dat ✅)
const NOT_COUNTED = 9; // число: племя 9 не трогается (Finish 0x821ac10)
const LOOT = { x: 150, y: 150 }; // число: предметы на землю в (150,150) (Finish 0x821ac10) ✅ С13

export const m05: MissionDescr = {
  ...BASE, no: M.vampire, province: 23, name: 'mission_name_05', objectives: 2, // число: провинция 23, две цели (§2.5)
  initialize(c) { // 0x821a6a0: только active 1, initialized 1, без окна (каждые сутки, пока active = 0 и complete = 0)
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, INITIALIZED, 1);
    c.ctx.emit({ type: 'missionStarted', mission: c.n, province: c.prov, early: false });
  },
  start(c) { // 0x821a6c0 (каждый вход): окно s0 (до расстановки ✅ С13); счётчики 0; здания-цели; король; misi005
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    c.live.sub = {};
    buildTargets(c);
    const king = findMissionMan(province(c), KING_MASK);
    c.live.sub.king = king ? king.index : 0;
    if (!king) c.ctx.emit({ type: 'missionWarning', mission: c.n, text: 'mission man not found' });
    const placed = placeManCfg(c, c.prov);
    c.live.sub.placedMen = placed.map(m => m.index);
    c.live.sub.placed = placed.length; // +0x70 («MansLeft 20» ✅)
  },
  check(c) { // 0x821a910: нет живых → 2; захват зданий; +0x54 ≠ 0 → возврат; король мёртв/нет → 1 (перекрывает)
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    captureTargets(c);
    if (targetsLeft(c) !== 0) return r;
    const k = c.live.sub.king, king = typeof k === 'number' && k ? manByIndex(province(c), k) : null;
    if (!king || !alive(king)) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821ac10
    if (c.m.flags[COMPLETE] === RESULT.success) {
      const p = province(c); // Man_Die (без Vaporize) всем живым племён 0…10 кроме игрока и 9
      for (let t = 0; t < Math.min(TRIBES, p.men.length); t++) {
        if (t === player(c) || t === NOT_COUNTED) continue;
        for (const m of menIn(p.men[t])) if (alive(m)) killMan(c, c.prov, m, false);
      }
      changeOwner(c, c.prov, player(c));
      for (const it of [ITEM.Heavens_Blade, ITEM.Shield_of_Protection, ITEM.Symbol_of_Magic]) dropItem(c, c.prov, LOOT.x, LOOT.y, it);
      addJewels(c.s, c.prov, c.P.SUV_VAMPIRE_JEWEL); // Province_AddStock(prov, 6, …) — казна ✅ С13 450 → 950
    }
    outcomeText(c, false); // окно — последним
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
