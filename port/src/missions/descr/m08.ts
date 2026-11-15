// М8 Violated Concordance — cMission_TwoRings, провинция 11 📖 formulas.md §2.8; ✅ С14 enter-11-fail (окно s0 при входе,
// 60 человек племени 7, половины кольца на земле, испанцы 11 с начала партии; провал «нет живых» — f0, владелец прежний).
import { ACTIVE, COMPLETE, INITIALIZED, M, RESULT, SPAIN, setFlag } from '../handler.ts';
import { alive } from '../people.ts';
import { CASTE, ITEM, dropItem, killMan, menIn, placeHero, placeManCfg } from '../body.ts';
import { BASE, changeOwner, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MCtx, type MissionDescr } from './base.ts';
import { lastTarget } from './targets.ts';

const PIECE1_AT = { x: 0x8f, y: 0xca }, PIECE2_AT = { x: 199, y: 0x162 }; // число: половины кольца на земле (Start 0x821c5e0)
const HERO = { x: 0x33, y: 0x86, id: 5 }; // число: герой каста 0x22 в (0x33, 0x86), имя 5 (Finish 0x821c920)
const LOOT_AT = { x: 0x8e, y: 0xa2 }; // число: cMI_Head_Cutter_Axe, cMI_Axitars_Blade на землю (Finish 0x821c920)

/** cBld_Ring::vslot51 0x8295d10 (человек вошёл в дом колец): items[0], items[1] — 0x18 и 0x19 в любом порядке → оба
 *  удаляются, человек получает cMI_RingTogether (0x1a), +0x178 := 1; племя не проверяется. Порт смотрит каждый Check
 *  людей в здании (Man.building) ❓ (у оригинала — в момент входа). */
function joinRings(c: MCtx): void {
  const house = c.live.sub.house;
  if (typeof house !== 'number' || !house) return;
  for (const l of province(c).men) for (const m of menIn(l)) {
    if (!alive(m) || m.building !== house || m.items.length < 2) continue; // число: две половины
    const t = [m.items[0].type, m.items[1].type].sort((a, b) => a - b);
    if (t[0] !== ITEM.RingPiece1 || t[1] !== ITEM.RingPiece2) continue;
    m.items = [{ type: ITEM.RingTogether, flag: 0, handle: 0 }];
    c.live.sub.ringsJoined = 1;
    c.ctx.emit({ type: 'ringsJoined', province: c.prov, man: m.index });
    return;
  }
}

export const m08: MissionDescr = {
  ...BASE, no: M.twoRings, province: 11, name: 'mission_name_08', // число: провинция миссии 8 (§1.1)
  initialize(c) { // 0x821c5c0: active 1, initialized 1, брифинга нет (с первых суток ✅)
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, INITIALIZED, 1);
    c.ctx.emit({ type: 'missionStarted', mission: c.n, province: c.prov, early: false });
  },
  start(c) { // 0x821c5e0: окно s0 (каждый вход ✅ С14); дом колец; misi008 (60 племени 7); половины кольца на землю
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    c.live.sub.house = lastTarget(c);
    if (!c.live.sub.house) c.ctx.emit({ type: 'missionWarning', mission: c.n, text: 'TwoRings: no ring house' }); // у оригинала Fatal
    c.live.sub.ringsJoined = 0; // +0x178 не сохраняется (Ring_InitCommon обнуляет)
    placeManCfg(c, c.prov);
    dropItem(c, c.prov, PIECE1_AT.x, PIECE1_AT.y, ITEM.RingPiece1);
    dropItem(c, c.prov, PIECE2_AT.x, PIECE2_AT.y, ITEM.RingPiece2);
  },
  check(c) { // 0x821c7d0: нет живых → 2; cBld_Ring+0x178 ≠ 0 → 1 (перекрывает)
    let r: number = noPlayerMen(c) ? RESULT.fail : RESULT.none;
    joinRings(c);
    if (c.live.sub.ringsJoined === 1) r = RESULT.success;
    return r;
  },
  finish(c) { // 0x821c920 (успех — ролик tworings.mpg)
    if (c.m.flags[COMPLETE] === RESULT.success) {
      changeOwner(c, c.prov, player(c));
      outcomeText(c, false);
      placeHero(c, c.prov, CASTE.spearHero, HERO.x, HERO.y, HERO.id, [ITEM.Earring_of_Shielding, ITEM.Spears_of_Piercing]);
      dropItem(c, c.prov, LOOT_AT.x, LOOT_AT.y, ITEM.Head_Cutter_Axe);
      dropItem(c, c.prov, LOOT_AT.x, LOOT_AT.y, ITEM.Axitars_Blade);
      // ManList_KillAll(prov+0x40cb8): гибнут все живые испанцы провинции (Man_Die)
      for (const m of menIn(province(c).men[SPAIN])) if (alive(m)) killMan(c, c.prov, m, false);
    } else outcomeText(c, false); // провал — владелец не меняется ✅ С14
  },
  reset: c => { c.live.sub = {}; }, // 0x821c840
  autoBattle: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective: (c, i) => i === 0 ? { text: 'mission08_obj_0', done: c.m.flags[COMPLETE] === RESULT.success } : null,
};
