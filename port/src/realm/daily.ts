// Сутки Realm 📖:
//   unitsAdvance — в Realm_AdvanceTime 0x81f97e0 до суточного цикла: каждый отряд (по порядку коллекции) кормится за N суток
//   (RealmUnit_FeedDays); все умерли — отряд снимается со всех дорог (FUN_08129830).
//   day — Realm_DailyTick 0x81f94a0 после миссий и ИИ (их зовёт ядро): города по порядку (cCross::vslot2 — команды отрядов),
//   дороги по порядку (Road_MoveUnits), союзники ≥ ALLIED_JOIN_YEARS лет отдают игроку провинцию каждые 7 суток
//   (Province_Annex). Перед этим — «перерисовка карты» (FUN_081f9ff0 обзор, FUN_081fc350 знакомство соседей) ❓ когда:
//   в оригинале — при рисовании карты после FUN_081f9b80 (смена владельца, отношений) и после загрузки.

import { DAYS_PER_YEAR, rndScaled, type GameState, type Params, type SimContext } from '../core/index.ts';
import { isAllied, isKnown, isSameSide, meet, DIP_TRIBES } from './diplomacy.ts';
import { crossRoads, F, unitTribe } from './model.ts';
import { changeOwner } from './province.ts';
import { crossDay, feedDays, moveRoad, offRoads, sweep, type CmdHandlers, type RealmCtx } from './units.ts';
import { enterCmd, tentingCmd } from './enter.ts';
import { tradeCmd } from './trade.ts';

export const HANDLERS: CmdHandlers = { enter: enterCmd, tenting: tentingCmd, trade: tradeCmd };
const WEEK = 7; // число: «uVar6 == (uVar6 / 7) * 7» — раз в 7 суток (Realm_DailyTick)

export function realmCtx(s: GameState, ctx: SimContext): RealmCtx {
  const rc: RealmCtx = { s, ctx, params: ctx.params, dead: new Set(), dirty: () => mapRefresh(s) };
  return rc;
}

/** FUN_081f9ff0 — обзор (+0x40a30): провинции «своей стороны» игрока (cTribe::IsSameSide) и их соседи по дорогам, провинции
 *  с отрядами игрока; FUN_081fc350 — знакомство: владельцы соседних по дороге провинций, незнакомые, — Tribe_Init (3) 📖. */
export function mapRefresh(s: GameState): void {
  const g = s.save.game, realm = g.realm, P = realm.provinces.items, player = g.playerTribe;
  for (const c of realm.crosses.items) for (const ri of crossRoads(c)) {
    const r = realm.roads.items[ri];
    const a = P[realm.crosses.items[r.fields[0]].province], b = P[realm.crosses.items[r.fields[2]].province];
    if (a !== b && a.owner !== b.owner && !isKnown(g.tribes, a.owner, b.owner)) meet(g.tribes, a.owner, b.owner);
  }
  const seen = new Array<boolean>(P.length).fill(false);
  for (const p of P) p.unk40a30 = isSameSide(g.tribes, player, p.owner) ? 1 : 0;
  for (const c of realm.crosses.items) {
    if (!P[c.province].unk40a30) continue;
    for (const ri of crossRoads(c)) {
      const r = realm.roads.items[ri];
      seen[realm.crosses.items[r.fields[0]].province] = true;
      seen[realm.crosses.items[r.fields[2]].province] = true;
    }
  }
  for (const u of realm.realmUnits.items) if (unitTribe(u) === player && u.fields[F.province] > 0) seen[u.fields[F.province] - 1] = true;
  seen.forEach((v, i) => { if (v) P[i].unk40a30 = 1; });
}

/** Отряды получают N суток (кормёжка) 📖. */
export function unitsAdvance(s: GameState, days: number, ctx: SimContext): void {
  const rc = realmCtx(s, ctx);
  const units = s.save.game.realm.realmUnits.items;
  for (let i = 0; i < units.length; i++) if (feedDays(rc, units[i], days)) offRoads(s, units[i]);
}

/** Realm_DailyTick: города, дороги, союзники 📖. */
export function realmDay(s: GameState, ctx: SimContext): void {
  const rc = realmCtx(s, ctx);
  mapRefresh(s);
  const realm = s.save.game.realm;
  for (let c = 0; c < realm.crosses.items.length; c++) crossDay(rc, c, HANDLERS);
  sweep(rc);
  for (let r = 0; r < realm.roads.items.length; r++) moveRoad(rc, r);
  allyAnnex(rc, ctx.params);
}

/** Союзник ≥ ALLIED_JOIN_YEARS·365 суток и число суток союза кратно 7 — случайная (Rnd·провинций + 1) его провинция
 *  переходит игроку (Province_Annex: ИИ — армию в людей и рабочих, шов; смена владельца без доли казны; наместник ❓) 📖. */
export function allyAnnex(rc: RealmCtx, p: Params): void {
  const g = rc.s.save.game, player = g.playerTribe, me = g.tribes[player];
  for (let t = 0; t < DIP_TRIBES; t++) {
    if (t === player || !isKnown(g.tribes, player, t) || !isAllied(g.tribes, player, t)) continue;
    const days = (g.realm.day - me.modification[t]) >>> 0; // Tribe_GetAllyDate 0x8159eb0 = modification
    if (days < (DAYS_PER_YEAR * p.ALLIED_JOIN_YEARS) >>> 0 || days % WEEK !== 0) continue;
    let n = 0;
    for (const pr of g.realm.provinces.items) if (pr.owner === t) n++;
    let k = rndScaled(rc.ctx.rng, n & BYTE, 1) & BYTE;
    for (let i = 0; i < g.realm.provinces.items.length; i++) {
      if (g.realm.provinces.items[i].owner !== t) continue;
      k = (k - 1) & BYTE;
      if (k === 0) annex(rc, i, player);
    }
  }
}
const BYTE = 0xff; // число: local_22, local_28 — байты (Realm_DailyTick)

/** Province_Annex 0x81d69a0: ИИ владельца — армия в людей (AISpawnArmy) и рабочие (AIPlaceWorkers) — шов ИИ; смена
 *  владельца (флаг 0); Governor_Run — шов экономики ❓ (не зовётся). */
export function annex(rc: RealmCtx, prov: number, to: number): void {
  const owner = rc.s.save.game.realm.provinces.items[prov].owner;
  rc.ctx.dispatch({ type: 'aiSpawnArmy', tribe: owner, province: prov });
  rc.ctx.dispatch({ type: 'aiPlaceWorkers', tribe: owner, province: prov });
  changeOwner(rc.s, prov, to, rc.ctx, rc.dirty);
  rc.ctx.emit({ type: 'annexed', province: prov, from: owner, to });
}
