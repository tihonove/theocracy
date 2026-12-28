// Что ИИ делает с картой Realm сам: маршрут (Realm_RouteDays 0x81f9d30) и новый отряд в городе (FUN_0812aaa0 +
// FUN_081287c0). Модуль ИИ не импортирует Realm (границы модулей), поэтому здесь — повтор тех же правил над полями
// сохранения (как в src/realm/route.ts, model.ts, units.ts park); совпадение с Realm проверяет tests/ai-realm-ops.test.ts.

import type { GameState, Realm, RealmUnit, Tribe, UnitCmd } from '../core/index.ts';

/** Режимы маршрута: 0 обычный, 1 — цель проходима (cUCMDEnter), 2 — всё проходимо (ИИ) 📖. */
export const ROUTE = { normal: 0, enter: 1, any: 2 } as const; // число: режимы Realm_RouteDays (param_6)
const NEUTRAL = 7; // число: племя нейтралов (cVar1 != '\a' в Realm_RouteDays)
const INF = 0xffffffff; // число: «бесконечность» узла (FUN_081f9c70)
const REL_ALLIED = 5, REL_UNKNOWN = 0, REL_WAR = 1; // число: значения relation (cTribe::RelationName 0x815a600)

const rel = (t: readonly Tribe[], a: number, b: number): number => t[a]?.relation[b] ?? REL_UNKNOWN;
/** Tribe_IsKnown (relation ≠ 0). */
export const isKnown = (t: readonly Tribe[], a: number, b: number): boolean => a !== b && rel(t, a, b) !== REL_UNKNOWN;
/** cTribe::IsAtWar 0x815a550 (relation = 1). */
export const isAtWar = (t: readonly Tribe[], a: number, b: number): boolean => rel(t, a, b) === REL_WAR;
/** Tribe_IsAllied (relation = 5). */
export const isAllied = (t: readonly Tribe[], a: number, b: number): boolean => rel(t, a, b) === REL_ALLIED;
/** cTribe::IsSelfOrAllied 0x815a220. */
const selfOrAllied = (t: readonly Tribe[], a: number, b: number): boolean => a === b || (isKnown(t, a, b) && rel(t, a, b) === REL_ALLIED);

/** Realm_RouteDays(from, to, племя, режим): найден ли путь и его длина в сутках — dist (u32 по +5 результата; InitProvinces
 *  берёт u16 по +5 — младшие 16 бит) 📖. Алгоритм — как src/realm/route.ts. */
export function route(realm: Realm, tribes: readonly Tribe[], from: number, to: number, tribe: number, mode: number): { found: boolean; days: number } {
  const n = realm.crosses.items.length;
  const prev = new Array<number>(n).fill(-1), act = new Array<boolean>(n).fill(false), dist = new Array<number>(n).fill(INF);
  prev[from] = from; act[from] = true; dist[from] = 0;
  let changed: number;
  do {
    changed = 0;
    for (let c = 0; c < n; c++) {
      if (!act[c] || c === to) continue;
      for (const ri of realm.crosses.items[c].longs.values) {
        const road = realm.roads.items[ri];
        const other = road.fields[ROAD_A] === c ? road.fields[ROAD_B] : road.fields[ROAD_B] === c ? road.fields[ROAD_A] : -1;
        if (other < 0) continue;
        const L = road.points.values.length >> 1;
        const owner = realm.provinces.items[realm.crosses.items[other].province].owner;
        const goal = mode === ROUTE.enter && other === to;
        const d = (L + dist[c]) >>> 0;
        if (d < dist[other] && (mode === ROUTE.any || ((goal || selfOrAllied(tribes, owner, tribe)) && (owner !== NEUTRAL || goal)))) {
          prev[other] = c; dist[other] = d; act[other] = true;
          changed++;
        }
      }
      act[c] = false;
    }
  } while (changed !== 0);
  return prev[to] < 0 ? { found: false, days: 0 } : { found: true, days: dist[to] };
}
const ROAD_A = 0, ROAD_B = 2; // число: номера полей Road.fields — города концов (+8, +0x10)

// ------------------------------------------------------------------ отряд

/** Номера полей RealmUnit.fields (порядок потока cRealmUnit, как F в src/realm/model.ts) 📖 0x812ac60. */
const F = { province: 0, tribe: 4, speed: 5, heading: 6, x: 10, y: 11, army: 12 } as const; // число: номера полей записи
const UNIT_FIELD_COUNT = 14, TAIL_COUNT = 5, STORE_BYTES = 0x1c, CARGO = 6; // число: размеры записи cRealmUnit (кодек)
const CMD_STEP = 3; // число: cCollection<cUnitCMD>(3) в FUN_0812aaa0
const NEW_HEADING = 4; // число: param_1[0x11] = 4 в FUN_0812aaa0
const CROSS_X = 0, CROSS_Y = 1; // число: номера полей Cross.fields (+4, +8 — точка города)

/** Новая команда (cUnitCMD::cUnitCMD 0x8129ed0): активна, режим, цель — город + 1. */
export const newCmd = (cls: string, targetCross: number, mode: number): UnitCmd => ({ cls, unk14: 1, unk4: mode, unk10: targetCross + 1 });

/** Отряд ИИ державы (cEmpireAI::Attack / SendScouts): FUN_0812aaa0(племя, cUCMDWait) — в коллекцию отрядов мира (в
 *  конец); FUN_081287c0 — встать в городе `cross` (список города, точка, город и провинция отряда); +4 = армия;
 *  FUN_082cbd80 — команды очищены, +0xa0 = 0; FUN_0812d880 — cUCMDEnter(город цели), режим 1 (ctor 0x812a630) 📖.
 *  Возвращает индекс отряда. */
export function spawnUnit(s: GameState, tribe: number, cross: number, targetCross: number, armies: number): number {
  const realm = s.save.game.realm;
  const fields = new Array<number>(UNIT_FIELD_COUNT).fill(0);
  fields[F.tribe] = tribe; fields[F.speed] = 1; fields[F.heading] = NEW_HEADING;
  const u: RealmUnit = {
    cmds: { step: CMD_STEP, items: [newCmd(CMD_ENTER, targetCross, ROUTE.enter)] }, currentCmd: 0,
    unkA4: new Array<number>(STORE_BYTES).fill(0), unkC4: 0, province: 0, men: { groups: [], singles: [] }, id: 0, fields,
    unk28: new Array<number>(CARGO).fill(0), unk2e: new Array<number>(CARGO).fill(0), tail: new Array<number>(TAIL_COUNT).fill(0),
  };
  realm.realmUnits.items.push(u);
  const idx = realm.realmUnits.items.length - 1;
  const c = realm.crosses.items[cross];
  if (!c.units.ids.includes(idx)) c.units.ids.push(idx);
  u.fields[F.x] = c.fields[CROSS_X]; u.fields[F.y] = c.fields[CROSS_Y];
  u.id = cross + 1; // FUN_0812c4d0: город + 1
  u.fields[F.province] = c.province + 1; // FUN_0812c1a0: провинция + 1 (+0x24 и +0xc0); отряд ИИ — не игрока, видимость не трогает
  u.province = c.province + 1;
  u.fields[F.army] = armies >>> 0;
  return idx;
}
const CMD_ENTER = 'cUCMDEnter'; // имя класса команды (фабрика cSaveObj)
