// Исполнитель команд Realm: поход (march), приказы отряду (unitGo/unitTent/unitEnter — cUnitCMDReq::Notify 0x82d8d00),
// караван (caravanTrade — деструктор cTradeVOTharm2: Trade(A), Trade(B), Last; caravanCargo / caravanDump — окно груза
// Tharm1, этап 16), Storage Limit (setStoreLimit — cPricesPanel
// Process 0x82d86a0: prov+0x40f4c[i]), дипломатия (diplomacy / diplomacyOffer — cVODiplomacy::Notify 0x815d870: действие у
// выбранной державы от игрока), автобой (provinceEmulate / provinceEscape — cVOProvExit), смена владельца (шов ИИ/миссий).

import type { Command, GameState, Man, ManList, RealmUnit, SimContext } from '../core/index.ts';
import { autobattleCommand } from './commands-battle.ts';
import { isNoConsent, isOffer, isSelfOrAllied, noConsent, offer, REL } from './diplomacy.ts';
import { CMD, F, newCmd, newUnit, ROUTE, T, unitCross, unitProvince, unitTribe } from './model.ts';
import { routeDays } from './route.ts';
import { changeOwner } from './province.ts';
import { emuOf, park, takeIntoUnit, type RealmCtx } from './units.ts';
import { caravanCargo, caravanDump } from './trade.ts';
import { realmCtx } from './daily.ts';
import './events.ts';

const CARGO = 6; // число: ресурсов 0…5 в флагах каравана и Storage Limit (cTradeVOTharm2, cPricesPanel)

/** Люди племени для похода: заданные номера (Man.index; лидер — со своим отрядом) или первые `count` по списку (отряды
 *  целиком, затем одиночки) ❓ (в оригинале — те, кто зашёл в постройку-выход: provinceLeave). */
function pickMen(l: ManList, count: number, ids?: readonly number[]): Man[] {
  const top = [...l.groups.map(g => g.leader), ...l.singles];
  if (ids) return top.filter(m => ids.includes(m.index));
  const out: Man[] = [];
  let n = 0;
  for (const m of top) {
    if (n >= count) break;
    out.push(m);
    n += 1 + (l.groups.find(g => g.leader === m)?.members.length ?? 0);
  }
  return out;
}

/** Поход: отряд из людей провинции `from` → город провинции `to` (GoTown + Wait), встаёт в городе `from` (FUN_081fa220). */
export function march(rc: RealmCtx, tribe: number, from: number, to: number, count: number, ids?: readonly number[]): number {
  const realm = rc.s.save.game.realm, src = realm.provinces.items[from], dst = realm.provinces.items[to];
  if (!src || !dst) return -1;
  const men = pickMen(src.men[tribe], count, ids);
  if (!men.length) return -1;
  // своя/союзная цель — GoTown + Wait (cUnitCMDReq 1), иначе — Enter (cUnitCMDReq 4, маршрут режима 1) ❓ выбор
  const g = rc.s.save.game;
  const u = isSelfOrAllied(g.tribes, tribe, dst.owner) ? newUnit(tribe, newCmd(CMD.goTown, dst.town)) : newUnit(tribe, newCmd(CMD.enter, dst.town, ROUTE.enter));
  if (u.cmds.items[0].cls === CMD.goTown) u.cmds.items.push(newCmd(CMD.wait, -1));
  realm.realmUnits.items.push(u);
  const emu = emuOf(rc, from);
  for (const m of men) takeIntoUnit(u, src, src.men[tribe], m, rc.params, emu);
  park(rc, src.town, u);
  const idx = realm.realmUnits.items.length - 1;
  rc.ctx.emit({ type: 'unitCreated', unit: idx, tribe, province: from });
  return idx;
}

/** Активность кнопок Caravan Command Panel (FUN_081ab710: серая кнопка — приказа нет) 📖, ✅ m5 (кадр cmd-noroute: к своему
 *  городу без пути все четыре серые; через союзный город — Wait и Enter активны):
 *  маршрут Realm_RouteDays от «откуда» (FUN_0812db10: цель текущей команды, иначе город отряда) до города провинции —
 *  Wait (FUN_0812db60): отряд на дороге или провинция отряда ≠ цели, цель — провинция игрока, путь режима 0;
 *  Enter (FUN_0812dbe0): цель — провинция игрока, путь режима 0; Attack (FUN_0812dca0): владелец цели ≠ племя отряда, путь
 *  режима 1; exchange goods (FUN_0812dc50 и др.): в городе, условие Wait, вместимость ≠ 0, провинция отряда ≠ цели, торговцев ≠ 0. */
export function canOrder(rc: RealmCtx, u: RealmUnit, province: number, kind: 'go' | 'tent' | 'enter' | 'trade'): boolean {
  const g = rc.s.save.game, realm = g.realm, p = realm.provinces.items[province], player = g.playerTribe;
  const cur = u.cmds.items[u.currentCmd];
  const from = cur && cur.unk10 ? cur.unk10 - 1 : unitCross(u);
  if (from < 0) return false; // «cRealmUnit::ActCross=NULL» (Fatal в оригинале)
  const route = (mode: number) => routeDays(realm, g.tribes, from, p.town, unitTribe(u), mode).next >= 0;
  const away = !u.id || unitProvince(u) !== province;
  const go = away && p.owner === player && route(ROUTE.normal);
  switch (kind) {
    case 'go': return go;
    case 'tent': return p.owner === player && route(ROUTE.normal);
    case 'enter': return p.owner !== unitTribe(u) && route(ROUTE.enter);
    case 'trade': return !!u.id && go && u.fields[F.capacity] !== 0 && unitProvince(u) !== province && u.fields[F.traders] !== 0;
  }
}

function order(rc: RealmCtx, tribe: number, unit: number, province: number, kind: 'go' | 'tent' | 'enter'): boolean {
  const realm = rc.s.save.game.realm, u = realm.realmUnits.items[unit], p = realm.provinces.items[province];
  if (!u || !p || unitTribe(u) !== tribe || !canOrder(rc, u, province, kind)) return false;
  u.currentCmd = 0;
  if (kind === 'go') u.cmds.items = [newCmd(CMD.goTown, p.town), newCmd(CMD.wait, -1)];
  else if (kind === 'tent') u.cmds.items = [newCmd(CMD.tenting, p.town)];
  else u.cmds.items = [newCmd(CMD.enter, p.town, ROUTE.enter)];
  return true;
}

export function realmCommand(s: GameState, c: Command, ctx: SimContext): boolean {
  const rc = realmCtx(s, ctx);
  const g = s.save.game;
  switch (c.type) {
    case 'march': return march(rc, c.tribe, c.from, c.to, c.count, c.men) >= 0 || reject(ctx, c, 'no men or no province');
    case 'unitGo': return order(rc, c.tribe, c.unit, c.province, 'go') || reject(ctx, c, 'no team/province, or the button is greyed out');
    case 'unitTent': return order(rc, c.tribe, c.unit, c.province, 'tent') || reject(ctx, c, 'no team/province, or the button is greyed out');
    case 'unitEnter': return order(rc, c.tribe, c.unit, c.province, 'enter') || reject(ctx, c, 'no team/province, or the button is greyed out');
    case 'caravanTrade': {
      const u = g.realm.realmUnits.items[c.unit], A = g.realm.provinces.items[c.from], B = g.realm.provinces.items[c.to];
      if (!u || !A || !B || unitTribe(u) !== c.tribe) return reject(ctx, c, 'no team/provinces');
      if (!canOrder(rc, u, c.to, 'trade')) return reject(ctx, c, 'the exchange goods button is greyed out');
      for (let r = 0; r < CARGO; r++) { u.unk28[r] = c.loadHere[r] ? 1 : 0; u.unk2e[r] = c.loadThere[r] ? 1 : 0; }
      u.tail[T.feedA] = c.feedHere ? 1 : 0; u.tail[T.feedB] = c.feedThere ? 1 : 0;
      u.tail[T.provA] = c.from + 1; u.tail[T.provB] = c.to + 1;
      u.cmds.items = [newCmd(CMD.trade, A.town), newCmd(CMD.trade, B.town), newCmd(CMD.last, -1)];
      u.currentCmd = 0;
      return true;
    }
    case 'caravanCargo': { // окно груза Tharm1 (cTradeVOTharm1::Process 0x82d67b0) — этап 16
      const u = g.realm.realmUnits.items[c.unit];
      if (!u || unitTribe(u) !== c.tribe) return reject(ctx, c, 'no team');
      return caravanCargo(rc, u, c.resource, c.delta) || reject(ctx, c, 'the team is on the road (boxes greyed out) or there is no province');
    }
    case 'caravanDump': { // «выбросить» Tharm1 (Notify 0x82d61e0, кнопка 0x6f + i) — этап 16
      const u = g.realm.realmUnits.items[c.unit];
      if (!u || unitTribe(u) !== c.tribe) return reject(ctx, c, 'no team');
      return caravanDump(u, c.resource) || reject(ctx, c, 'no resource');
    }
    case 'setStoreLimit': {
      const p = g.realm.provinces.items[c.province];
      if (!p || p.owner !== c.tribe) return reject(ctx, c, 'not your province');
      for (let r = 0; r < CARGO; r++) p.storageLimit[r] = c.limits[r] >>> 0;
      return true;
    }
    case 'diplomacy': {
      if (!isNoConsent(c.action)) return reject(ctx, c, `no action ${c.action}`);
      const before = g.tribes[c.tribe]?.relation[c.other] ?? REL.unknown;
      const ok = noConsent({ s, ctx, today: g.realm.day, dirty: rc.dirty }, c.action, c.other, c.tribe);
      ctx.emit({ type: 'diplomacyResult', tribe: c.tribe, other: c.other, action: c.action, accepted: ok, before });
      return true;
    }
    case 'diplomacyOffer': {
      if (!isOffer(c.action)) return reject(ctx, c, `no action ${c.action}`);
      const before = g.tribes[c.tribe]?.relation[c.other] ?? REL.unknown;
      const ok = offer({ s, ctx, today: g.realm.day, dirty: rc.dirty }, c.action, c.other, c.tribe, c.jewels >>> 0);
      ctx.emit({ type: 'diplomacyResult', tribe: c.tribe, other: c.other, action: c.action, accepted: ok, before });
      return true;
    }
    case 'provinceChangeOwner':
      if (!g.realm.provinces.items[c.province]) return reject(ctx, c, 'no such province');
      changeOwner(s, c.province, c.tribe, ctx, rc.dirty, !!c.chain);
      return true;
    default:
      return autobattleCommand(rc, c);
  }
}

function reject(ctx: SimContext, c: Command, reason: string): true {
  ctx.emit({ type: 'unhandled', command: c, reason: `realm: ${reason}` });
  return true;
}
