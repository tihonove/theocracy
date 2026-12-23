// Карта Realm оригинала (cMapBitmap) — то, что её перерисовка меняет в партии: обзор провинций (+0x40a30) и знакомство
// соседних держав. Разбор — stages/94-ally-vision/out/research.md (📖 адреса, ✅ записи эталона).
//
// Карта — кэш cBigMap+0xc0. «Сброс» FUN_081f9b80 (cMemBlock::Free) её освобождает: смена владельца (Province_ChangeOwner
// 0x81d6570), новое отношение у второй стороны (восемь Tribe_* с признаком 0), загрузка (FUN_081f99b0 → FUN_081f9370).
// Рисует её заново FUN_081a7720 — в первом же кадре экрана Realm (cBigMap::vslot1 0x81a8000): конец кадра цикла Realm
// (FUN_081a67a0: ввод → Realm_AdvanceTime, до 10 суток → рисование) и цикл письма державы (FUN_08162390, тот же экран).
// В провинции и под окном миссии экран другой — карта ждёт возврата на Realm. Экрана симуляция не знает: конец кадра Realm —
// конец такта ядра на экране Realm (step.ts), кадр письма — diplomacy.ts.

import type { GameState } from './state.ts';
import type { SaveData, Tribe } from './save/index.ts';

const TRIBE_NONE_A = 9, TRIBE_NONE_B = 10; // число: cTribe::IsSameSide 0x815a590 — племена 9 и 10 ни с кем не «свои»
const ALLIED = 5, NEUTRAL = 3; // число: Tribe_IsAllied — отношение 5; Tribe_Init 0x815a6e0 — знакомство = 3

/** cTribe::IsSameSide 0x815a590 (сам — да; 9/10 — нет; иначе Tribe_IsKnown (relation ≠ 0) и союз) 📖. */
export function isSameSide(save: SaveData, a: number, b: number): boolean {
  if (a === b) return true;
  if (a === TRIBE_NONE_A || a === TRIBE_NONE_B || b === TRIBE_NONE_A || b === TRIBE_NONE_B) return false;
  return (save.game.tribes[a]?.relation[b] ?? 0) === ALLIED;
}

/** Поля объектов Realm (раскладка — загрузчики, codec.ts). */
const ROAD_FROM = 0, ROAD_TO = 2; // число: cRoad +0x8 и +0x10 — поля 0 и 2 Road.fields (cRoad::cRoad 0x8129240) 📖
const UNIT_PROVINCE = 0, UNIT_TRIBE = 4; // число: cRealmUnit +0x24 (номер + 1, 0 — нет) и +0x20 — поля 0 и 4 RealmUnit.fields 📖

/**
 * FUN_081f9ff0: Province.unk40a30 — «провинция открыта игроку»:
 *  1) каждая провинция: IsSameSide(игрок, владелец) ? 1 : 0;
 *  2) перекрёсток (Cross) открытой провинции открывает провинции обоих концов каждой своей дороги
 *     (cCross+0x38 — номера дорог = Cross.longs; концы дороги +0x8/+0x10 — номера перекрёстков; +0x20 перекрёстка —
 *     номер провинции, FUN_08128560 переводит его в указатель);
 *  3) провинция, где стоит или куда идёт отряд Realm игрока (FUN_0812c1e0 +0x20 — племя, FUN_0812c490 +0x24 — провинция).
 * Метки шагов 2–3 копятся отдельно и ставятся в конце (шаг 2 смотрит только итог шага 1) 📖 ✅.
 */
export function updateKnownProvinces(save: SaveData): void {
  const realm = save.game.realm, provs = realm.provinces.items, player = save.game.playerTribe;
  const mark = new Uint8Array(provs.length);
  provs.forEach(p => { p.unk40a30 = isSameSide(save, player, p.owner) ? 1 : 0; });
  const crosses = realm.crosses.items, roads = realm.roads.items;
  const markCross = (c: number) => { const pr = crosses[c]?.province; if (pr !== undefined && pr < mark.length) mark[pr] = 1; };
  for (const c of crosses) {
    if (!provs[c.province]?.unk40a30) continue;
    for (const r of c.longs.values) {
      const road = roads[r];
      if (!road) continue;
      markCross(road.fields[ROAD_FROM]);
      markCross(road.fields[ROAD_TO]);
    }
  }
  for (const u of realm.realmUnits.items) {
    const p = u.fields[UNIT_PROVINCE] - 1;
    if (u.fields[UNIT_TRIBE] === player && p >= 0 && p < mark.length) mark[p] = 1;
  }
  mark.forEach((m, i) => { if (m) provs[i].unk40a30 = 1; });
}

/** FUN_081fc350 — владельцы соседних по дороге провинций, ещё не знакомые, знакомятся: Tribe_Init (relation = 3 у обоих) 📖. */
function meetNeighbours(save: SaveData): void {
  const realm = save.game.realm, P = realm.provinces.items, t = save.game.tribes;
  const meet = (a: Tribe | undefined, b: number) => { if (a && a.relation[b] === 0) a.relation[b] = NEUTRAL; };
  for (const c of realm.crosses.items) for (const ri of c.longs.values) {
    const r = realm.roads.items[ri];
    if (!r) continue;
    const a = P[realm.crosses.items[r.fields[ROAD_FROM]].province], b = P[realm.crosses.items[r.fields[ROAD_TO]].province];
    if (a === b || a.owner === b.owner || (t[a.owner]?.relation[b.owner] ?? 0) !== 0) continue;
    meet(t[a.owner], b.owner);
    meet(t[b.owner], a.owner);
  }
}

/** FUN_081f9b80 — сброс карты: обзор и знакомства пересчитает её ближайшая перерисовка. */
export function realmMapReset(s: GameState): void { s.mapDirty = true; }

/** Кадр экрана Realm (cBigMap::vslot1): карта сброшена — рисуется заново (FUN_081a7720: обзор, затем знакомства). */
export function realmMapDraw(s: GameState): void {
  if (!s.mapDirty) return;
  delete s.mapDirty;
  updateKnownProvinces(s.save);
  meetNeighbours(s.save);
}
