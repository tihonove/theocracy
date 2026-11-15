// Провинция глазами Realm: смена владельца (Province_ChangeOwner 0x81d6570), перевод людей племени (Province_TransferTribe
// 0x81d6340), мирная передача союзника (Province_Annex 0x81d69a0), склады провинции для каравана и еды в пути
// (FUN_081d45c0, FUN_081d4770, Province_AddStock 0x81d4a10 с флагом 1 — только готовые неснесённые склады) 📖.

import { isStore, type Building, type GameState, type Man, type ManList, type Province, type SimContext } from '../core/index.ts';
import { DIP_TRIBES, provincesOf } from './diplomacy.ts';
import { alive } from './model.ts';
import { NEUTRAL } from './route.ts';

export const SPAIN = 6; // число: племя испанцев
/** Племён с людьми в провинции (cManList ×11) и перебор Province_ChangeOwner (`local_7 < 8`) 📖. */
export const CHANGE_OWNER_TRIBES = 8; // число: Province_ChangeOwner — цикл по племенам 0…7
const MSG_LOST_TO_NEUTRAL = 10; // число: сообщение 10 (FUN_0806a170) — провинция игрока ушла нейтралам

// ------------------------------------------------------------------ склады провинции

/** Готовый неснесённый склад (vslot 0xa8 «склад» && !+0xb8 && !+0xb9) 📖. */
export const liveStore = (b: Building): boolean => isStore(b) && !b.underConstruction && !b.unkB9;
const STORED = 6; // число: ресурсы 0…5 в складе (6 — драгоценности, казна племени)
const sum6 = (b: Building): number => { let s = 0; for (let r = 0; r < STORED; r++) s += b.stock[r]; return s; };

/** FUN_081d45c0(prov, r, 1): запас ресурса в готовых складах; r = 6 — казна владельца 📖. */
export function storeAmount(s: GameState, p: Province, r: number): number {
  if (r === STORED) return s.save.game.tribes[p.owner].jewel;
  let n = 0;
  for (const b of p.buildings) if (liveStore(b)) n += b.stock[r];
  return n;
}
/** FUN_081d4770(prov, r, n, 1): взять из готовых складов по порядку (Building_TakeStock); r = 6 — из казны. */
export function takeFromStores(s: GameState, p: Province, r: number, n: number): number {
  if (r === STORED) { const t = s.save.game.tribes[p.owner]; const k = Math.min(n, t.jewel); t.jewel -= k; return k; }
  if (n === 0) return 0;
  n = Math.min(n, storeAmount(s, p, r));
  let left = n;
  for (const b of p.buildings) if (liveStore(b) && left) { const k = Math.min(left, b.stock[r]); b.stock[r] -= k; left -= k; }
  return n;
}
/** FUN_081d4510(prov, 1): свободно в готовых складах — Σ(capacity − Σ6 ресурсов) 📖. */
export function storesFree(p: Province): number {
  let free = 0;
  for (const b of p.buildings) if (liveStore(b)) free += Math.max(0, b.capacity - sum6(b));
  return free;
}
/** Province_AddStock(prov, r, n, 1): не больше свободного в складах (FUN_081d4510(prov, 1)); по складам по порядку
 *  (Building_PutStock: до capacity − Σ6); r = 6 — в казну владельца 📖. */
export function addToStores(s: GameState, p: Province, r: number, n: number): number {
  if (r === STORED) { s.save.game.tribes[p.owner].jewel += n; return n; }
  if (n === 0) return 0;
  n = Math.min(n, storesFree(p));
  let left = n;
  for (const b of p.buildings) if (liveStore(b) && left) { const k = Math.min(left, Math.max(0, b.capacity - sum6(b))); b.stock[r] += k; left -= k; }
  return n;
}

// ------------------------------------------------------------------ люди племени, владелец

/** Перевести человека (и его членов) в список племени `to` (cProvince::vslot47 0x81d1520 — смена племени; из постройки
 *  выводится vslot 0x98) 📖/❓ подробности vslot47 (переход каст, FUN_081bf000) не разобраны. */
function retribe(m: Man, to: number): void {
  m.tribe = to;
  m.building = 0;
}

/** Province_TransferTribe(prov, from, to): люди племени `from` (лидеры с членами, одиночки) → племени `to`; постройки
 *  племени `from` → `to` (FUN_081b0680) 📖. */
export function transferTribe(p: Province, from: number, to: number): void {
  if (from === to) return;
  const src = p.men[from], dst = p.men[to];
  if (!src || !dst) return;
  for (const g of src.groups) { retribe(g.leader, to); for (const m of g.members) retribe(m, to); dst.groups.push(g); }
  for (const m of src.singles) { retribe(m, to); dst.singles.push(m); }
  src.groups = []; src.singles = [];
  for (const b of p.buildings) if (b.tribe === from) b.tribe = to;
}

/** Province_ChangeOwner(prov, new, flag) 📖: сообщение «потеряна нейтралам»; захват между державами < 6 — победитель берёт
 *  казна_побеждённого / число_его_провинций (побеждённый теряет столько же); владелец, постройки — новому; люди нового
 *  племени — Man_CmdStop (тактика, этап 8 — не делается); люди прочих племён 0…7 — новому (TransferTribe); к испанцам —
 *  миссии провинции сбрасываются (этап 12: событие); emptyDays = 0; карта Realm перерисовывается (знакомство, обзор). */
export function changeOwner(s: GameState, prov: number, to: number, ctx: SimContext, dirty: () => void): void {
  const g = s.save.game, p = g.realm.provinces.items[prov];
  if (!p) return;
  const from = p.owner;
  if (from === g.playerTribe && to === NEUTRAL) ctx.emit({ type: 'realmMessage', code: MSG_LOST_TO_NEUTRAL, province: prov });
  if (from < DIP_TRIBES && to < DIP_TRIBES) {
    // GetJewels(старого) читается дважды: до прибавки новому и после — при old = new доля считается от увеличенной казны
    // (✅ эталон А3: победа на своей провинции 450 → 450 + 225 − ⌊675/2⌋ = 338; Е1/Е2: Axocopan 2833 → 2775)
    const n = provincesOf(g.realm, from), loser = g.tribes[from];
    if (n) {
      g.tribes[to].jewel += Math.trunc(loser.jewel / n);
      loser.jewel -= Math.trunc(loser.jewel / n);
    }
  }
  p.owner = to;
  for (const b of p.buildings) b.tribe = to;
  for (let t = 0; t < CHANGE_OWNER_TRIBES; t++) if (t !== to) transferTribe(p, t, to);
  if (to === SPAIN) ctx.emit({ type: 'provinceToSpain', province: prov });
  dirty();
  p.emptyDays = 0;
  ctx.emit({ type: 'provinceOwner', province: prov, from, to });
}

/** Живые люди списка (все уровни). */
export function aliveMen(l: ManList): Man[] {
  const a: Man[] = [];
  for (const g of l.groups) { if (alive(g.leader)) a.push(g.leader); for (const m of g.members) if (alive(m)) a.push(m); }
  for (const m of l.singles) if (alive(m)) a.push(m);
  return a;
}
