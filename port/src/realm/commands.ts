// Исполнитель команд Realm: поход (march), приказы отряду (unitGo/unitTent/unitEnter — cUnitCMDReq::Notify 0x82d8d00),
// караван (caravanTrade — деструктор cTradeVOTharm2: Trade(A), Trade(B), Last), Storage Limit (setStoreLimit — cPricesPanel
// Process 0x82d86a0: prov+0x40f4c[i]), дипломатия (diplomacy / diplomacyOffer — cVODiplomacy::Notify 0x815d870: действие у
// выбранной державы от игрока), автобой (provinceEmulate / provinceEscape — cVOProvExit), смена владельца (шов ИИ/миссий).

import type { Command, GameState, Man, ManList, SimContext } from '../core/index.ts';
import { autobattleCommand } from './commands-battle.ts';
import { isNoConsent, isOffer, isSelfOrAllied, noConsent, offer, REL } from './diplomacy.ts';
import { CMD, newCmd, newUnit, ROUTE, T, unitTribe } from './model.ts';
import { changeOwner } from './province.ts';
import { park, takeIntoUnit, type RealmCtx } from './units.ts';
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
  for (const m of men) takeIntoUnit(u, src.men[tribe], m, rc.params);
  park(rc, src.town, u);
  const idx = realm.realmUnits.items.length - 1;
  rc.ctx.emit({ type: 'unitCreated', unit: idx, tribe, province: from });
  return idx;
}

function order(rc: RealmCtx, tribe: number, unit: number, province: number, kind: 'go' | 'tent' | 'enter'): boolean {
  const realm = rc.s.save.game.realm, u = realm.realmUnits.items[unit], p = realm.provinces.items[province];
  if (!u || !p || unitTribe(u) !== tribe) return false;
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
    case 'march': return march(rc, c.tribe, c.from, c.to, c.count, c.men) >= 0 || reject(ctx, c, 'нет людей или провинции');
    case 'unitGo': return order(rc, c.tribe, c.unit, c.province, 'go') || reject(ctx, c, 'нет отряда/провинции');
    case 'unitTent': return order(rc, c.tribe, c.unit, c.province, 'tent') || reject(ctx, c, 'нет отряда/провинции');
    case 'unitEnter': return order(rc, c.tribe, c.unit, c.province, 'enter') || reject(ctx, c, 'нет отряда/провинции');
    case 'caravanTrade': {
      const u = g.realm.realmUnits.items[c.unit], A = g.realm.provinces.items[c.from], B = g.realm.provinces.items[c.to];
      if (!u || !A || !B || unitTribe(u) !== c.tribe) return reject(ctx, c, 'нет отряда/провинций');
      for (let r = 0; r < CARGO; r++) { u.unk28[r] = c.loadHere[r] ? 1 : 0; u.unk2e[r] = c.loadThere[r] ? 1 : 0; }
      u.tail[T.feedA] = c.feedHere ? 1 : 0; u.tail[T.feedB] = c.feedThere ? 1 : 0;
      u.tail[T.provA] = c.from + 1; u.tail[T.provB] = c.to + 1;
      u.cmds.items = [newCmd(CMD.trade, A.town), newCmd(CMD.trade, B.town), newCmd(CMD.last, -1)];
      u.currentCmd = 0;
      return true;
    }
    case 'setStoreLimit': {
      const p = g.realm.provinces.items[c.province];
      if (!p || p.owner !== c.tribe) return reject(ctx, c, 'не своя провинция');
      for (let r = 0; r < CARGO; r++) p.storageLimit[r] = c.limits[r] >>> 0;
      return true;
    }
    case 'diplomacy': {
      if (!isNoConsent(c.action)) return reject(ctx, c, `нет действия ${c.action}`);
      const before = g.tribes[c.tribe]?.relation[c.other] ?? REL.unknown;
      const ok = noConsent({ s, ctx, today: g.realm.day, dirty: rc.dirty }, c.action, c.other, c.tribe);
      ctx.emit({ type: 'diplomacyResult', tribe: c.tribe, other: c.other, action: c.action, accepted: ok, before });
      return true;
    }
    case 'diplomacyOffer': {
      if (!isOffer(c.action)) return reject(ctx, c, `нет действия ${c.action}`);
      const before = g.tribes[c.tribe]?.relation[c.other] ?? REL.unknown;
      const ok = offer({ s, ctx, today: g.realm.day, dirty: rc.dirty }, c.action, c.other, c.tribe, c.jewels >>> 0);
      ctx.emit({ type: 'diplomacyResult', tribe: c.tribe, other: c.other, action: c.action, accepted: ok, before });
      return true;
    }
    case 'provinceChangeOwner':
      if (!g.realm.provinces.items[c.province]) return reject(ctx, c, 'нет провинции');
      changeOwner(s, c.province, c.tribe, ctx, rc.dirty);
      return true;
    default:
      return autobattleCommand(rc, c);
  }
}

function reject(ctx: SimContext, c: Command, reason: string): true {
  ctx.emit({ type: 'unhandled', command: c, reason: `realm: ${reason}` });
  return true;
}
