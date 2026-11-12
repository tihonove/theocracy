// Наместник (governor.md, governor-jobs.md) 📖: покупка во дворце (Palace_BuyGovernor 0x828f7a0), проверка «есть наместник»
// (Province_HasGovernor 0x81d8610), веса работ cJobHandler (SetJob 0x80b8de0, Normalize 0x80b8d20).
// Раздача работ Governor_Run 0x80ba970 — см. governorRun.

import type { GameState, Params, Province, SimContext } from '../core/index.ts';
import { C } from './ids.ts';
import { T } from './buildings.ts';
import { alive, createMan, VOID_REASON } from './men.ts';
import { governorJewelsMissing } from './formulas.ts';
import { subResource, recount } from './stock.ts';

/** Province_HasGovernor 0x81d8610: живой одиночка касты 7 у владельца и здание типа 0x26 (дворец) 📖. */
export function hasGovernor(p: Province): boolean {
  const gov = (p.men[p.owner]?.singles ?? []).some(m => m.casteField === C.Governor && alive(m));
  return gov && p.buildings.some(b => b.type === T.Bossbld);
}

/** Есть живой наместник племени дворца (cBld_Bossbld::vslot64 0x828f710) 📖. */
const palaceHasGovernor = (p: Province, tribe: number): boolean =>
  (p.men[tribe]?.singles ?? []).some(m => m.casteField === C.Governor && alive(m));

/** Palace_BuyGovernor 0x828f7a0: наместника ещё нет и драгоценностей хватает (Palace_GovernorJewelsMissing = 0) — создать
 *  человека касты 7 у дворца и списать EGY_DB_GOVERNOR_ARA из казны (FUN_081d4770(prov, 6, цена)) 📖 ✅ G1, B7.
 *  Человек создаётся по образцу касты ❓ (men.ts casteTemplate); нет образца — казна всё равно списывается ❓. */
export function buyGovernor(st: GameState, index: number, building: number, ctx: SimContext): boolean {
  const p = st.save.game.realm.provinces.items[index];
  const b = p.buildings.find(x => x.index === building && x.type === T.Bossbld);
  if (!b || palaceHasGovernor(p, b.tribe)) return false;
  const treasury = st.save.game.tribes[p.owner].jewel;
  if (governorJewelsMissing(treasury, ctx.params) !== 0) return false;
  const m = createMan(st, p, C.Governor, b.tribe, VOID_REASON.fromBuilding, ctx);
  if (m) m.unk100 = b.index;
  subResource(st.save.game, p, recount(st.save.game, p, ctx.params), RES_JEWEL, ctx.params.EGY_DB_GOVERNOR_ARA);
  return true;
}
const RES_JEWEL = 6; // число: ресурс «драгоценности» (FUN_081d4770(prov, 6, …))

/** Вес работы ≤ 10000 (сотые доли процента) — cJobHandler::SetJob 0x80b8de0 📖 governor-jobs.md. */
export const JOB_WEIGHT_MAX = 10000; // число: «Too big weight for job» (cJobHandler::SetJob)

/** cJobHandler::SetJob 0x80b8de0: задать вес работы (тип 0…8); больше 10000 или нет такой работы — отказ 📖. */
export function setJobWeight(p: Province, job: number, value: number): boolean {
  if (!(value >= 0 && value <= JOB_WEIGHT_MAX)) return false;
  const j = p.jobs.find(x => x.type === job);
  if (!j) return false;
  j.value = Math.trunc(value);
  return true;
}

/** Governor_Run 0x80ba970 — раздача работ наместником (governor-jobs.md). НЕ РЕАЛИЗОВАНО в куске Б ❓: алгоритм разобран
 *  этапом 4 по коду, но не сверен; в порте — ничего не делает (assumptions.md). */
export function governorRun(_st: GameState, _index: number, _ctx: SimContext): void { /* кусок В/Г */ }

export type { Params };
