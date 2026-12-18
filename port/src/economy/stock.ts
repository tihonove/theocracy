// Склад провинции: пересчёт запасов и положить/взять ресурс — как методы cProvince оригинала (production.md §2–3) 📖:
//   Province_RecountResources 0x81d2f50 (vslot66), GetResource (vslot68), AddToStores (vslot69), AddResource (vslot70),
//   SubFromStores (vslot71), SubResource (vslot72), FreeStoreSpace (vslot73); Building_PutStock 0x81b4830 / TakeStock 0x81b4910.
// Поля resTotal/resInStores/freeSpace/freeStoreSpace провинции (+0x4099c…) в сохранении нет — это «Ledger», который
// пересчитывается в начале Emulate/EatHealBirth и правится операциями так же, как в оригинале (не пересчётом).

import { cargoShape, type Building, type GameInfo, type Params, type Province } from '../core/index.ts';
import { costOf, isDemolished, isStoreType, produces, consumes } from './buildings.ts';
import { R, STORED_RESOURCES, C } from './ids.ts';

export interface Ledger {
  /** Всего по ресурсам (+0x4099c): склады + прочие здания + груз людей владельца; [6] — казна племени. */
  total: number[];
  /** Только склады (+0x409b8); [6] — казна. */
  inStores: number[];
  /** +0x409d4 и +0x409d8 — свободно в складах (обе считаются одинаково, расходятся по операциям) 📖. */
  freeSpace: number;
  freeStoreSpace: number;
}

const sum6 = (b: Building): number => { let s = 0; for (let r = 0; r < STORED_RESOURCES; r++) s += b.stock[r]; return s; };

/** Готовый неснесённый склад (условие везде: vslot40 && !underConstruction && !demolished) 📖. */
export const isLiveStore = (b: Building): boolean => isStoreType(b) && !b.underConstruction && !isDemolished(b);

/** Предел склада здания: готовое — capacity (+0xae), стройка — Σcost (Building_PutStock) 📖. */
export function limitOf(b: Building, p: Params): number {
  return b.underConstruction ? costOf(b.type, p).reduce((a, x) => a + x, 0) : b.capacity;
}

/** Положить в здание не больше свободного места (драгоценности — без предела; 7 — ничего) 📖 Building_PutStock. */
export function putStock(b: Building, r: number, n: number, p: Params): number {
  if (r === R.none) return 0;
  if (r !== R.jewel) n = Math.min(n, Math.max(0, limitOf(b, p) - sum6(b)));
  b.stock[r] += n;
  return n;
}

/** Взять из здания до n 📖 Building_TakeStock. */
export function takeStock(b: Building, r: number, n: number): number {
  if (r === R.none) return 0;
  n = Math.min(n, b.stock[r]);
  b.stock[r] -= n;
  return n;
}

/** Province_RecountResources 0x81d2f50 📖. */
export function recount(g: GameInfo, p: Province, params: Params): Ledger {
  const L: Ledger = { total: new Array<number>(R.count).fill(0), inStores: new Array<number>(R.count).fill(0), freeSpace: 0, freeStoreSpace: 0 };
  const jewels = g.tribes[p.owner]?.jewel ?? 0;
  for (let r = 0; r < R.count; r++) {
    if (r === R.jewel) { L.total[r] = jewels; L.inStores[r] = jewels; continue; }
    for (const b of p.buildings) if (isLiveStore(b)) {
      L.total[r] += b.stock[r]; L.inStores[r] += b.stock[r];
      const free = limitOf(b, params) - sum6(b);
      L.freeSpace += free; L.freeStoreSpace += free;
    }
    for (const b of p.buildings) if (!isLiveStore(b)) L.total[r] += b.stock[r];
  }
  // груз людей владельца — один обход на все ресурсы (этап 72: был обход на каждый ресурс); к каждому total[r] прибавки идут
  // в том же порядке (склады, прочие здания, люди по menInOrder), поэтому суммы те же
  recountStats.calls++;
  const l = p.men[p.owner], total = L.total;
  if (l) { // порядок menInOrder: отряды (члены, затем лидер), затем одиночки
    const n = R.count, jewel = R.jewel;
    const cargoOf = (c: readonly number[]) => { recountStats.menVisits++; for (let r = 0; r < n; r++) if (r !== jewel) total[r] += c[r]; };
    for (let i = 0; i < l.groups.length; i++) {
      const g = l.groups[i], ms = g.members;
      for (let k = 0; k < ms.length; k++) cargoOf(ms[k].cargo);
      cargoOf(g.leader.cargo);
    }
    for (let i = 0; i < l.singles.length; i++) cargoOf(l.singles[i].cargo);
  }
  return L;
}

const recountStats = { calls: 0, menVisits: 0 };
/** Счётчики пересчёта запасов (страж сложности, этап 72): вызовов и обходов людей (было — обход людей на каждый ресурс). */
export const recountCounters = (): { calls: number; menVisits: number } => ({ ...recountStats });

/** Province_AddToStores (vslot69): только в склады; драгоценности — в казну. Возвращает, сколько легло 📖. */
export function addToStores(g: GameInfo, p: Province, L: Ledger, r: number, n: number, params: Params): number {
  if (r === R.jewel) { g.tribes[p.owner].jewel += n; L.total[r] += n; return n; }
  let put = 0;
  for (const b of p.buildings) if (isLiveStore(b)) { put += putStock(b, r, n - put, params); if (put === n) break; }
  L.total[r] += put; L.inStores[r] += put; L.freeSpace -= put; L.freeStoreSpace -= put;
  return put;
}

/** Province_AddResource (vslot70): сперва склады, потом здания, которые этот ресурс потребляют или производят;
 *  что не влезло — пропадает (возврат не проверяют); драгоценности — в казну 📖 production.md §2. */
export function addResource(g: GameInfo, p: Province, L: Ledger, r: number, n: number, params: Params): number {
  if (r === R.jewel) { g.tribes[p.owner].jewel += n; L.total[r] += n; return n; }
  let put = 0;
  for (const b of p.buildings) if (isLiveStore(b)) { put += putStock(b, r, n - put, params); if (put === n) break; }
  L.inStores[r] += put; L.freeStoreSpace -= put;
  if (put < n)
    for (const b of p.buildings) {
      if (isStoreType(b) || b.underConstruction || isDemolished(b)) continue;
      if (!consumes(b, r) && !produces(b, r)) continue;
      put += putStock(b, r, n - put, params);
      if (put === n) break;
    }
  L.total[r] += put; L.freeSpace -= put;
  return put;
}

/** Province_SubFromStores (vslot71): только из складов 📖. */
export function subFromStores(g: GameInfo, p: Province, L: Ledger, r: number, n: number): number {
  if (r === R.jewel) { n = Math.min(n, g.tribes[p.owner].jewel); g.tribes[p.owner].jewel -= n; L.total[r] -= n; return n; }
  let got = 0;
  for (const b of p.buildings) if (isLiveStore(b)) { got += takeStock(b, r, n - got); if (got === n) break; }
  L.total[r] -= got; L.inStores[r] -= got; L.freeSpace += got; L.freeStoreSpace += got;
  return got;
}

/** Province_SubResource (vslot72): с людей владельца (члены и лидеры отрядов; из одиночек — только рабы), потом из
 *  прочих зданий (не склады, а также снесённые и строящиеся), потом из складов 📖 production.md §3. Каждому обойдённому
 *  человеку — Man_SubResource → vslot3 (картинка груза ламы, cargoShape; этап 48) 📖. */
export function subResource(g: GameInfo, p: Province, L: Ledger, r: number, n: number): number {
  if (r === R.jewel) { n = Math.min(n, g.tribes[p.owner].jewel); g.tribes[p.owner].jewel -= n; L.total[r] -= n; return n; }
  let got = 0, fromStores = 0;
  if (n !== 0) {
    const list = p.men[p.owner] ?? { groups: [], singles: [] };
    outer: for (const g2 of list.groups) {
      for (const m of g2.members) { const k = Math.min(m.cargo[r], n - got); got += k; m.cargo[r] -= k; cargoShape(m); }
      const k = Math.min(g2.leader.cargo[r], n - got); g2.leader.cargo[r] -= k; got += k; cargoShape(g2.leader);
      if (got === n) break outer;
    }
    if (got < n)
      for (const m of list.singles) {
        if (m.caste !== C.Slave) continue;
        const k = Math.min(m.cargo[r], n - got); got += k; m.cargo[r] -= k; cargoShape(m);
        if (got === n) break;
      }
    if (got < n) {
      for (const b of p.buildings) if (!isLiveStore(b)) { got += takeStock(b, r, n - got); if (got === n) break; }
      if (got < n)
        for (const b of p.buildings) if (isLiveStore(b)) { const k = takeStock(b, r, n - got); got += k; fromStores += k; if (got === n) break; }
    }
  }
  L.inStores[r] -= fromStores; L.freeStoreSpace += fromStores;
  L.total[r] -= got; L.freeSpace += got;
  return got;
}

/** Свободно в готовых складах: Σ(capacity − Σ6 ресурсов) (FUN_081d4510(prov, 1)) — сообщение 4, если < 10 ❓ смысл 📖. */
export function storeFreeSpace(p: Province, params: Params): number {
  let f = 0;
  for (const b of p.buildings) if (isLiveStore(b)) f += limitOf(b, params) - sum6(b);
  return f;
}

/** «Кэш» запасов на проход зданий (local_3c и aiStack_20 в Province_Emulate): что есть и что уже положено в сами здания. */
export interface Cache { have: number[]; added: number[] }
export const newCache = (L: Ledger): Cache => ({ have: L.total.slice(), added: new Array<number>(R.count).fill(0) });

/** Применить разницу кэша к провинции: d = have − GetResource − added; d < 0 → SubResource(−d), d > 0 → AddResource(d)
 *  (конец Province_Emulate / Province_EatHealBirth) 📖. Отрицательный остаток — Fatal в оригинале; здесь — событие. */
export function applyCache(g: GameInfo, p: Province, L: Ledger, c: Cache, params: Params, onNegative?: (r: number) => void): void {
  for (let r = 0; r < R.count; r++) {
    if (c.have[r] < 0) onNegative?.(r);
    const d = c.have[r] - L.total[r] - c.added[r];
    if (d < 0) subResource(g, p, L, r, -d);
    else if (d > 0) addResource(g, p, L, r, d, params);
  }
}

/** «Storage capacity» Province Info по экономике: занято в готовых складах (6 ресурсов) / Σ вместимости готовых складов
 *  (Province_RecountResources) 📖 ✅ S6, S9, C7, B2. */
export function storageOf(p: Province, params: Params): { used: number; total: number } {
  let used = 0, total = 0;
  for (const b of p.buildings) if (isLiveStore(b)) { used += sum6(b); total += limitOf(b, params); }
  return { used, total };
}
