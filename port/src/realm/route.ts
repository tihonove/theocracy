// Маршрут по Realm — Realm_RouteDays 0x81f9d30 (caravans.md §2) 📖, построчно:
//   у каждого города узел {prev, active, dist}: сброс (prev 0, active 0, dist 0xffffffff), старт — {prev = from, 0, active};
//   повторять, пока были обновления: по городам по порядку — активный и не цель: по его дорогам по порядку —
//   other = другой конец, L = точек дороги (+0x34); если L + dist(c) < dist(other) (без знака) и
//   (режим 2 или ((режим 1 и other — цель) или IsSelfOrAllied(владелец other, племя)) и (владелец other ≠ 7 или режим 1 и
//   other — цель)) — other := {prev = c, dist = L + dist(c), active}; затем c неактивен.
//   Ответ: цель недостижима — {0, 0}; иначе первый шаг — город, чей prev = from, и dist(цель). Цель не задана — dist −1.

import type { Realm } from '../core/index.ts';
import { RF, roadOther, roadPoints, ROUTE, crossRoads } from './model.ts';
import { isSelfOrAllied, type TribeView } from './diplomacy.ts';

export const NEUTRAL = 7; // число: племя нейтралов (cVar1 != '\a' в Realm_RouteDays)
const INF = 0xffffffff; // число: «бесконечность» узла (FUN_081f9c70)

export interface Route {
  /** Первый город пути (индекс) или −1 — пути нет. */
  next: number;
  /** Сутки пути (Σ точек дорог), 0 — пути нет; −1 (0xffffffff) — цель не задана. */
  days: number;
}

/** Realm_RouteDays(from, to, племя, режим) 📖. `tribes` — племена (отношения), `realm` — города и дороги. */
export function routeDays(realm: Realm, tribes: TribeView, from: number, to: number, tribe: number, mode: number): Route {
  if (to < 0) return { next: -1, days: -1 };
  const n = realm.crosses.items.length;
  const prev = new Array<number>(n).fill(-1), act = new Array<boolean>(n).fill(false), dist = new Array<number>(n).fill(INF);
  prev[from] = from; act[from] = true; dist[from] = 0;
  let changed: number;
  do {
    changed = 0;
    for (let c = 0; c < n; c++) {
      if (!act[c] || c === to) continue;
      for (const ri of crossRoads(realm.crosses.items[c])) {
        const road = realm.roads.items[ri];
        const other = roadOther(road, c);
        const L = roadPoints(road);
        const owner = realm.provinces.items[realm.crosses.items[other].province].owner;
        const passable = isSelfOrAllied(tribes, owner, tribe);
        const goal = mode === ROUTE.enter && other === to;
        const d = (L + dist[c]) >>> 0;
        if (d < dist[other] && (mode === ROUTE.any || ((goal || passable) && (owner !== NEUTRAL || goal)))) {
          prev[other] = c; dist[other] = d; act[other] = true;
          changed++;
        }
      }
      act[c] = false;
    }
  } while (changed !== 0);
  if (prev[to] < 0) return { next: -1, days: 0 };
  let k = to;
  while (prev[k] !== from) k = prev[k];
  return { next: k, days: dist[to] };
}

/** Дорога между соседними городами a и b (FUN_08128a30: «Town not found» — −1). */
export function roadBetween(realm: Realm, a: number, b: number): number {
  for (const ri of crossRoads(realm.crosses.items[a])) if (roadOther(realm.roads.items[ri], a) === b) return ri;
  return -1;
}

/** Город по направлению от города (FUN_08128960): дорога с направлением dir у этого города → другой конец; нет — −1. */
export function crossInDir(realm: Realm, cross: number, dir: number): number {
  for (const ri of crossRoads(realm.crosses.items[cross])) {
    const r = realm.roads.items[ri];
    const d = cross === r.fields[RF.a] ? r.fields[RF.dirA] : r.fields[RF.dirB];
    if (d === dir) return roadOther(r, cross);
  }
  return -1;
}
