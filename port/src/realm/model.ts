// Модель Realm поверх полей сохранения (core/save/types.ts: RealmUnit, Road, Cross, UnitCmd). Тип ядра не меняется: поля
// с ❓ там разобраны здесь по Load/Save оригинала и названы аксессорами (входящие этапу 5, 2026-11-14) 📖:
//   cRealmUnit::cRealmUnit(stream) 0x812ac60 / Save 0x812b090, новый отряд FUN_0812aaa0;
//   cRoad 0x8129240, cRoadUnitItem 0x8129400, cCross/cTown FUN_08128590, cUnitCMD 0x8129fe0 (+0x14, +4, +0x10).
// Всё состояние отрядов, дорог и городов — в полях сохранения (загрузил .tsg эталона → N суток → сравнил).

import type { Coll, Cross, Man, ManList, Province, Realm, RealmUnit, Road, UnitCmd } from '../core/index.ts';

// ------------------------------------------------------------------ отряд: поля записи (RealmUnit.fields)

/** Номера полей `RealmUnit.fields` (порядок потока после +0x10; UNIT_FIELDS кодека) 📖 0x812ac60. */
export const F = {
  province: 0, // число: номер поля — +0x24 провинция отряда + 1 (0 — нет)
  cornEaters: 1, // число: номер поля — +0x1c едоков только кукурузы (ламы)
  meatEaters: 2, // число: номер поля — +0x18 едоков только мяса (ягуары)
  bothEaters: 3, // число: номер поля — +0x14 едоков «оба» (люди)
  tribe: 4, // число: номер поля — +0x20 племя (u8)
  speed: 5, // число: номер поля — +0x3f точек дороги в сутки (u16; конструктор ставит 1)
  heading: 6, // число: номер поля — +0x44 направление (из дороги: +0xc/+0x14; новый отряд — 4)
  ownSide: 7, // число: номер поля — +0x48 «на стороне игрока» (u8; FUN_08129580, FUN_08128830)
  roadLeft: 8, // число: номер поля — +0x49 осталось точек до конца дороги (Road_SetUnitPos)
  capacity: 9, // число: номер поля — +0x4e вместимость груза (Σ vslot6 людей: ламы LAMA_LOAD)
  x: 10, // число: номер поля — +0x52 точка на карте Realm
  y: 11, // число: номер поля — +0x56
  army: 12, // число: номер поля — +0x04 армия-число (ИИ, испанцы; 0 — отряд из людей)
  traders: 13, // число: номер поля — +0x0c торговцев (каста 0x20) в отряде
} as const;

/** Номера `RealmUnit.tail`: +0x34 провинция A + 1, +0x38 провинция B + 1, +0x3c кормить в A, +0x3d кормить в B, +0x3e ❓. */
export const T = { provA: 0, provB: 1, feedA: 2, feedB: 3 } as const; // число: номера полей tail (порядок потока)

export const unitTribe = (u: RealmUnit): number => u.fields[F.tribe];
/** Город, где стоит отряд (индекс cCross), или −1 — на дороге (+0x10 = индекс + 1) 📖. */
export const unitCross = (u: RealmUnit): number => u.id - 1;
/** Провинция отряда (+0x24) или −1. */
export const unitProvince = (u: RealmUnit): number => u.fields[F.province] - 1;
export const unitArmy = (u: RealmUnit): number => u.fields[F.army];

/** Склад отряда +0xa4 (7 × u32 в `unkA4` байтами LE): ресурсы 0…5; слот 6 — два u16 (пайки, UCMDTrade_LoadFood). */
export function storeGet(u: RealmUnit, r: number): number {
  const b = u.unkA4, o = r * BYTES_U32;
  return (b[o] | (b[o + 1] << BYTE_BITS) | (b[o + 2] << BYTE2_BITS) | (b[o + 3] << BYTE3_BITS)) >>> 0; // число: байты u32 LE
}
export function storeSet(u: RealmUnit, r: number, v: number): void {
  const b = u.unkA4, o = r * BYTES_U32, x = v >>> 0;
  b[o] = x & BYTE; b[o + 1] = (x >>> BYTE_BITS) & BYTE; b[o + 2] = (x >>> BYTE2_BITS) & BYTE; b[o + 3] = x >>> BYTE3_BITS; // число: байты u32 LE
}
const BYTES_U32 = 4, BYTE = 0xff, BYTE_BITS = 8, BYTE2_BITS = 16, BYTE3_BITS = 24; // число: раскладка u32 LE
/** Слот пайков (6): старшие 16 бит — пайки кукурузы (FUN_0812c500/c5b0), младшие — мяса (FUN_0812c560/c5e0) 📖. */
export const RATION_SLOT = 6; // число: слот склада 6 (вес 0 в сумме груза, .data 0x84c8f85)
const U16 = 0xffff, HI = 16; // число: половины u32
export const rationCorn = (u: RealmUnit): number => storeGet(u, RATION_SLOT) >>> HI;
export const rationMeat = (u: RealmUnit): number => storeGet(u, RATION_SLOT) & U16;
export function setRations(u: RealmUnit, corn: number, meat: number): void {
  storeSet(u, RATION_SLOT, (((corn & U16) << HI) | (meat & U16)) >>> 0);
}
/** Ресурсов, считаемых в грузе: 0…5 (веса .data 0x84c8f85 = 1,1,1,1,1,1,0) 📖. */
export const CARGO_RESOURCES = 6; // число: веса 0x84c8f85 — у слота 6 вес 0

/** Занято в складе: Σ ресурсов 0…5 (FUN_080b80d0). */
export function storeUsed(u: RealmUnit): number {
  let s = 0;
  for (let r = 0; r < CARGO_RESOURCES; r++) s += storeGet(u, r);
  return s >>> 0;
}
/** Свободно в складе (FUN_080b8150): если занято больше предела (+0xc4) — «предохранительный клапан» по ресурсам 0…5
 *  (снимает излишек с каждого по очереди), затем предел − занято 📖. */
export function storeFree(u: RealmUnit): number {
  while (storeUsed(u) > u.unkC4 >>> 0) {
    for (let r = 0; r < CARGO_RESOURCES; r++) storeTake(u, r, storeUsed(u) - (u.unkC4 >>> 0));
  }
  return ((u.unkC4 >>> 0) - storeUsed(u)) | 0;
}
/** Взять до n (FUN_080b8240): возвращает взятое. */
export function storeTake(u: RealmUnit, r: number, n: number): number {
  const have = storeGet(u, r), k = Math.min(have, n >>> 0);
  storeSet(u, r, have - k);
  return k;
}
/** Положить (FUN_080b8200): слот 6 — без предела; иначе не больше свободного места. Возвращает положенное 📖. */
export function storePut(u: RealmUnit, r: number, n: number): number {
  if (r === RATION_SLOT) { storeSet(u, r, storeGet(u, r) + n); return n; }
  const k = Math.min(n >>> 0, Math.max(0, storeFree(u)));
  storeSet(u, r, storeGet(u, r) + k);
  return k;
}

// ------------------------------------------------------------------ дорога, город

/** `Road.fields`: +8 город A, +0xc направление у A, +0x10 город B, +0x14 направление у B, +0x2c середина 📖 0x8129240. */
export const RF = { a: 0, dirA: 1, b: 2, dirB: 3, mid: 4 } as const; // число: номера полей Road.fields
/** Точек дороги (+0x34): длина в «сутках» для маршрута 📖. */
export const roadPoints = (r: Road): number => r.points.values.length >> 1;
export const roadPoint = (r: Road, i: number): { x: number; y: number } => ({ x: r.points.values[i * 2], y: r.points.values[i * 2 + 1] }); // число: tPoint<long> — 2 числа на точку
/** Другой конец дороги (FUN_081296f0): не её город — −1. */
export function roadOther(r: Road, cross: number): number {
  if (cross === r.fields[RF.a]) return r.fields[RF.b];
  return cross === r.fields[RF.b] ? r.fields[RF.a] : -1;
}
/** Направление дороги у города (FUN_08129a70): 0 N, 1 S, 2 W, 3 E 📖. */
export const roadDirAt = (r: Road, cross: number): number => (cross === r.fields[RF.a] ? r.fields[RF.dirA] : r.fields[RF.dirB]);
/** Дороги города (cAsRay<long> +0x38 — индексы дорог). */
export const crossRoads = (c: Cross): number[] => c.longs.values;
export const crossXY = (c: Cross): { x: number; y: number } => ({ x: c.fields[0], y: c.fields[1] });

/** Владелец провинции города. */
export const crossOwner = (realm: Realm, cross: number): number => realm.provinces.items[realm.crosses.items[cross].province].owner;

// ------------------------------------------------------------------ команды отряда

/** Классы команд (cSaveObj — фабрика по имени) 📖. */
export const CMD = { last: 'cUnitCMDLast', goTown: 'cUCMDGoTown', tenting: 'cUCMDTenting', enter: 'cUCMDEnter', wait: 'cUCMDWait', trade: 'cUCMDTrade', die: 'cUCMDDie' } as const;
/** Режимы маршрута Realm_RouteDays: 0 обычный, 1 — цель проходима всегда (cUCMDEnter: this[1] = 1), 2 — ИИ (всё). */
export const ROUTE = { normal: 0, enter: 1, any: 2 } as const; // число: режимы Realm_RouteDays (param_6)
/** Новая команда (cUnitCMD::cUnitCMD 0x8129ed0): активна (+0x14 = 1), режим 0 (Enter — 1), цель — город + 1. */
export function newCmd(cls: string, targetCross: number, mode: number = ROUTE.normal): UnitCmd {
  return { cls, unk14: 1, unk4: mode, unk10: targetCross + 1 };
}

// ------------------------------------------------------------------ люди

export const DOING_DEAD_SOFT = 2; // число: cMan+0x11c == 2 — «не живой» в проверках оригинала (умирает)
export const DOING_GHOST = 10; // число: cMan+0x11c == 10 — призрак
/** Жив (проверка оригинала: HP > 0 и действие ≠ 2, ≠ 10) 📖. */
export const alive = (m: Man): boolean => m.cur[0] > 0 && m.doing !== DOING_DEAD_SOFT && m.doing !== DOING_GHOST;

/** Люди списка в порядке обхода оригинала: у каждого отряда сперва члены, потом лидер; затем одиночки (Province_BattleTurn). */
export function menMembersFirst(l: ManList): Man[] {
  const a: Man[] = [];
  for (const g of l.groups) a.push(...g.members, g.leader);
  a.push(...l.singles);
  return a;
}
/** Лидеры и одиночки (без членов) — обход «верхнего уровня» (RealmUnit_FeedDays, UCMDEnter_Enter, автобой). */
export function topMen(l: ManList): Man[] {
  return [...l.groups.map(g => g.leader), ...l.singles];
}
/** Все люди списка: лидер, его члены, …, одиночки (порядок RealmUnit_FeedDays). */
export function menLeaderFirst(l: ManList): Man[] {
  const a: Man[] = [];
  for (const g of l.groups) a.push(g.leader, ...g.members);
  a.push(...l.singles);
  return a;
}
export const emptyList = (): ManList => ({ groups: [], singles: [] });

/** Пустой отряд (FUN_0812aaa0): племя, первая команда; скорость 1, направление 4, склад пуст 📖. */
export function newUnit(tribe: number, first: UnitCmd | null): RealmUnit {
  const fields = new Array<number>(UNIT_FIELD_COUNT).fill(0);
  fields[F.tribe] = tribe; fields[F.speed] = 1; fields[F.heading] = NEW_HEADING;
  return {
    cmds: { step: CMD_STEP, items: first ? [first] : [] }, currentCmd: 0,
    unkA4: new Array<number>(STORE_BYTES).fill(0), unkC4: 0, province: 0,
    men: emptyList(), id: 0, fields,
    unk28: new Array<number>(CARGO_RESOURCES).fill(0), unk2e: new Array<number>(CARGO_RESOURCES).fill(0),
    tail: new Array<number>(TAIL_COUNT).fill(0),
  };
}
const UNIT_FIELD_COUNT = 14, TAIL_COUNT = 5, STORE_BYTES = 0x1c; // число: размеры записи cRealmUnit (UNIT_FIELDS, UNIT_TAIL кодека)
const CMD_STEP = 3; // число: cCollection<cUnitCMD>(3) в FUN_0812aaa0
const NEW_HEADING = 4; // число: param_1[0x11] = 4 в FUN_0812aaa0

/** Удалить отряд из коллекции мира (FUN_082d0fa0) и поправить ссылки-индексы: дороги, города, ИИ (realmUnit, −1 — нет). */
export function removeUnitAt(realm: Realm, ai: readonly ({ provinces: { realmUnit: number }[] } | null)[], idx: number): void {
  realm.realmUnits.items.splice(idx, 1);
  const fix = (v: number) => (v > idx ? v - 1 : v);
  for (const r of realm.roads.items) {
    r.units.items = r.units.items.filter(it => it.unit !== idx);
    for (const it of r.units.items) it.unit = fix(it.unit);
  }
  for (const c of realm.crosses.items) c.units.ids = c.units.ids.filter(i => i !== idx).map(fix);
  for (const a of ai) if (a) for (const p of a.provinces) {
    if (p.realmUnit === idx) p.realmUnit = NO_UNIT;
    else if (p.realmUnit !== NO_UNIT && p.realmUnit > idx) p.realmUnit--;
  }
}
/** «Нет отряда» в cAIProvince (−1 в потоке) 📖 0x80537b0. */
export const NO_UNIT = 0xffffffff; // число: −1 как u32 (cAIProvince::cAIProvince)

export const provinceOf = (realm: Realm, i: number): Province | undefined => realm.provinces.items[i];
export const collItems = <X>(c: Coll<X>): X[] => c.items;
