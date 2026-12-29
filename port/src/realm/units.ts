// Отряды Realm (cRealmUnit) — люди отряда, еда в пути, команды, дороги и города 📖 (caravans.md §2–3, trade.md):
//   кормёжка за N суток RealmUnit_FeedDays 0x812bcb0 / RealmUnit_FeedMan 0x812b410 (из склада отряда, иначе из складов
//   провинции, где отряд), учёт едоков и груза FUN_0812d900 (человек в отряд) / FUN_0812d9e0 (из отряда), пересчёт FUN_0812bfd0;
//   сутки города cCross::vslot2 0x8128890 → исполнение текущей команды FUN_0812cc00 (vslot5 0x812a450 / FUN_0812a3a0);
//   дороги Road_MoveUnits 0x8129870, Road_SetUnitPos 0x8129720, FUN_08129580, cRoad::AddNewUnit FUN_081295f0, Town_UnitArrives
//   0x8128b00, стоянка в городе FUN_081287c0 / FUN_08128830; гибель отряда FUN_0812d740 (люди — в провинцию 0).

import { cargoShape, rndScaled, type GameState, type Man, type ManList, type Params, type Province, type RealmUnit, type SimContext } from '../core/index.ts';
import { capacityOf, C, DIET, dietOf, freeLoadOf } from './castes.ts';
import { isSelfOrAllied } from './diplomacy.ts';
import {
  alive, CARGO_RESOURCES, CMD, F, newCmd, removeUnitAt, RF, roadPoint, roadPoints, ROUTE, storeFree, storeGet, storePut, storeTake,
  storeUsed, unitCross, unitTribe,
} from './model.ts';
import { leaveBuildingClosed, storeAmount, takeFromStores, unassignWorkClosed } from './province.ts';
import { roadBetween, routeDays } from './route.ts';

/** Общее окружение суточных дел Realm. */
export interface RealmCtx {
  s: GameState;
  ctx: SimContext;
  params: Params;
  /** Карта Realm устарела (FUN_081f9b80) — пересчитать обзор и знакомство. */
  dirty: () => void;
  /** Отряды, уничтоженные за сутки (удаляются в конце обхода городов — индексы не сдвигаются посреди обхода). */
  dead: Set<RealmUnit>;
}

const FOOD_MAX = 250; // число: FOOD_MAX — глобальная .data 0x84c862d (не selap; food.md)
const HUNGRY_MONTHS_X2 = 3; // число: «MONTH/DAY·3/2» RealmUnit_FeedMan (как Man_IsHungry)
const DAYS_PER_MONTH = 20; // число: календарь — DAT_085a587c/DAY_SECONDS (FUN_080b7b00)
const MSG = { hungry: 0xd, starvedAll: 0xf, unitAttack: 0xb, attacked: 1, enemyCame: 0 } as const; // число: коды сообщений FUN_0806a170/FUN_08069fd0

export const unitIndex = (s: GameState, u: RealmUnit): number => s.save.game.realm.realmUnits.items.indexOf(u);

// ------------------------------------------------------------------ учёт людей отряда

/** FUN_0812d900 — человек вошёл в отряд: едок по диете, вместимость += vslot4, торговец +1, груз человека (0…5) → склад
 *  отряда (не больше свободного; с человека снимается весь), пересчёт 📖. */
export function countIn(u: RealmUnit, m: Man, p: Params): void {
  const d = dietOf(m);
  if (d === DIET.meat) u.fields[F.meatEaters]++; else if (d === DIET.corn) u.fields[F.cornEaters]++; else u.fields[F.bothEaters]++;
  u.fields[F.capacity] += capacityOf(m, p);
  u.unkC4 = u.fields[F.capacity];
  if (m.casteField === C.trader) u.fields[F.traders]++;
  for (let r = 0; r < CARGO_RESOURCES; r++) { storePut(u, r, m.cargo[r]); m.cargo[r] = 0; }
  cargoShape(m); // Man_SubResource → vslot3 (этап 48)
  recount(u, p);
}

/** FUN_0812d9e0 — человек вышел из отряда (или умер): едок −1; излишек = свободное место человека (vslot5: у ламы
 *  LAMA_LOAD − груз) − свободно в складе отряда (FUN_080b8150); пока излишек > 0 и склад не пуст — случайный ресурс
 *  (Rnd·6) по одному со склада на человека (FUN_080b8240 / Man_AddResource); торговец −1; вместимость −= vslot4 📖 ✅ x25
 *  (этап 48: вход отряда 10 лам со складом 180 — первая лама пустая, у остальных по 20 вперемешку). */
export function countOut(u: RealmUnit, m: Man, p: Params, ctx: SimContext): void {
  const d = dietOf(m);
  if (d === DIET.meat) u.fields[F.meatEaters]--; else if (d === DIET.corn) u.fields[F.cornEaters]--; else u.fields[F.bothEaters]--;
  let excess = (freeLoadOf(m, p) - storeFree(u)) << SHORT_SHIFT >> SHORT_SHIFT; // short
  while (excess > 0 && storeUsed(u) !== 0) {
    const r = rndScaled(ctx.rng, CARGO_RESOURCES);
    if (freeLoadOf(m, p) !== 0 && storeTake(u, r, 1) !== 0) { excess--; m.cargo[r]++; cargoShape(m); } // Man_AddResource → vslot3
  }
  if (m.casteField === C.trader) u.fields[F.traders]--;
  u.fields[F.capacity] -= capacityOf(m, p);
  u.unkC4 = u.fields[F.capacity];
}
const SHORT_SHIFT = 16; // число: приведение к short (sVar1 в FUN_0812d9e0)

/** FUN_0812bfd0: вместимость = Σ vslot4 живых людей (флаги состава +0xcc… — только для вида, в сохранении нет) 📖. */
export function recount(u: RealmUnit, p: Params): void {
  let cap = 0;
  for (const g of u.men.groups) {
    if (!alive(g.leader)) continue;
    cap += capacityOf(g.leader, p);
    for (const m of g.members) if (alive(m)) cap += capacityOf(m, p);
  }
  for (const m of u.men.singles) if (alive(m)) cap += capacityOf(m, p);
  u.fields[F.capacity] = cap;
  u.unkC4 = cap;
}

/** Едоков всего (+0x14 + +0x18 + +0x1c). */
export const eaters = (u: RealmUnit): number => u.fields[F.bothEaters] + u.fields[F.meatEaters] + u.fields[F.cornEaters];

/** ChangeToEmuMode 0x80965a0 уходящему из провинции `prov`: открытая — шов боя; закрытая — выносливость до полной (живому). */
export function emuOf(rc: RealmCtx, prov: number): (m: Man, leader: Man | null) => void {
  const open = rc.s.screen.kind === 'province' && rc.s.screen.province === prov;
  const ops = open ? rc.ctx.battleOps?.(rc.s, prov) : null; // один раз на отряд: шов заново считает занятость сетки
  return ops?.toEmuMode ? (m, l) => ops.toEmuMode!(m, l) : m => { if (alive(m)) m.cur[1] = m.max[1]; };
}

/** Человек (с членами отряда, если лидер) из провинции `prov` в отряд (FUN_081e9d90 0x81e9d90): ChangeToEmuMode (`emu` — emuOf),
 *  выходит из постройки (prov vslot 0x98 — слот и menInside), снимается с работы (vslot 0xfc — assignedMen), учёт в отряде
 *  ✅ этап 108 (human-25, human-22, human-16). */
export function takeIntoUnit(u: RealmUnit, prov: Province, list: ManList, m: Man, p: Params, emu: (m: Man, leader: Man | null) => void): void {
  const out = (x: Man, leader: Man | null): void => {
    emu(x, leader);
    if (x.building) leaveBuildingClosed(prov, x);
    unassignWorkClosed(prov, x);
    countIn(u, x, p);
  };
  const gi = list.groups.findIndex(g => g.leader === m);
  if (gi >= 0) {
    const g = list.groups[gi];
    out(g.leader, null);
    for (const x of g.members) out(x, g.leader);
    list.groups.splice(gi, 1);
    u.men.groups.push(g);
    return;
  }
  out(m, null);
  const si = list.singles.indexOf(m);
  if (si >= 0) list.singles.splice(si, 1);
  u.men.singles.push(m);
}

// ------------------------------------------------------------------ еда в пути

/** RealmUnit_FeedMan 0x812b410 за `days` суток 📖:
 *  хочет есть (food < FOOD_MAX − max(C, M)) — диета: мясо / кукуруза / «оба» (мясо, если в складах провинции кукурузы
 *  не больше мяса); единица — из склада отряда, иначе из складов провинции, где отряд; food += MEATSTRENGTH/CORNSTRENGTH;
 *  голоден (food < FOOD_MAX − max − 30) — сообщение 0xd; пустой желудок — HP −= STARVINGHPPERDAY·days, иначе food −= days;
 *  умер — вышел из учёта отряда (FUN_0812d9e0). Ветка «погонщик умер — ламы гибнут» недостижима (hp ≤ урон при hp > 0). */
export function feedMan(rc: RealmCtx, u: RealmUnit, m: Man, days: number): void {
  if (!alive(m)) return;
  const { s, params: p } = rc;
  const prov = s.save.game.realm.provinces.items[u.fields[F.province] - 1];
  const cornHere = prov ? storeAmount(s, prov, 0) : 0, meatHere = prov ? storeAmount(s, prov, 1) : 0;
  if (m.food < FOOD_MAX - Math.max(p.MEATSTRENGTH, p.CORNSTRENGTH)) {
    const d = dietOf(m);
    const r = d === DIET.meat ? 1 : d === DIET.corn ? 0 : (cornHere <= meatHere ? 1 : 0);
    if (storeTake(u, r, 1) !== 0 || (prov && takeFromStores(s, prov, r, 1) !== 0)) m.food = addFood(m.food, r ? p.MEATSTRENGTH : p.CORNSTRENGTH);
  }
  const hungryAt = FOOD_MAX - Math.max(p.MEATSTRENGTH, p.CORNSTRENGTH) - Math.trunc(DAYS_PER_MONTH * HUNGRY_MONTHS_X2 / 2); // число: «/2»
  if (m.food < hungryAt) rc.ctx.emit({ type: 'realmMessage', code: MSG.hungry, unit: unitIndex(s, u) });
  let delta = 0;
  if (m.food === 0) delta = Math.trunc(-p.STARVINGHPPERDAY * days);
  else m.food = addFood(m.food, -days);
  addHp(m, delta);
  if (!alive(m)) countOut(u, m, p, rc.ctx);
}
const addFood = (f: number, d: number): number => Math.min(FOOD_MAX, Math.max(0, f + d)); // Man_AddFood 0x8098ec0
/** Man_AddHP 0x80988c0: HP в [0, max]; 0 — смерть: призрак (doing 10) ❓ (смерть — модуль боя). */
export function addHp(m: Man, d: number): void {
  m.cur[0] = Math.max(0, Math.min(m.max[0], m.cur[0] + d));
  if (m.cur[0] === 0) m.doing = DOING_GHOST;
}
const DOING_GHOST = 10; // число: cMan+0x11c призрак

/** RealmUnit_FeedDays 0x812bcb0: отряд из людей (армия-число = 0) — каждого живого кормить за N суток (лидер, его члены,
 *  …, одиночки); пересчёт; живых нет — сообщение 0xf, команды → cUCMDDie в текущем городе (на дороге — в городе
 *  провинции 0, туда же и ставится). Возвращает «все умерли» (тогда отряд снимается со всех дорог) 📖. */
export function feedDays(rc: RealmCtx, u: RealmUnit, days: number): boolean {
  if (u.fields[F.army] !== 0) return false;
  let living = 0;
  const feed = (m: Man) => { if (!alive(m)) return; feedMan(rc, u, m, days); if (alive(m)) living++; };
  for (const g of u.men.groups) { if (!alive(g.leader)) continue; feed(g.leader); for (const m of g.members) feed(m); }
  for (const m of u.men.singles) feed(m);
  recount(u, rc.params);
  if (living !== 0) return false;
  const realm = rc.s.save.game.realm;
  rc.ctx.emit({ type: 'realmMessage', code: MSG.starvedAll, province: u.fields[F.province] - 1 });
  u.cmds.items = []; u.currentCmd = 0;
  let at = unitCross(u);
  if (at < 0) { at = realm.provinces.items[0].town; park(rc, at, u); }
  u.cmds.items.push(newCmd(CMD.die, at));
  return true;
}

// ------------------------------------------------------------------ города и дороги

/** FUN_0812c1a0: провинция отряда (+0x24 и +0xc0); отряд игрока делает её видимой (+0x40a30 = 1) 📖. */
export function setProvince(s: GameState, u: RealmUnit, prov: number): void {
  u.fields[F.province] = prov + 1;
  u.province = prov + 1;
  if (prov >= 0 && unitTribe(u) === s.save.game.playerTribe) s.save.game.realm.provinces.items[prov].unk40a30 = 1;
}
/** FUN_0812c4d0: город отряда (+0x10); +0xc0 = провинция в городе, 0 на дороге 📖. */
export function setCross(u: RealmUnit, cross: number): void {
  u.id = cross + 1;
  u.province = cross < 0 ? 0 : u.fields[F.province];
}
/** FUN_081287c0 — встать в городе: в список города, точка = город, город и провинция отряда 📖. */
export function park(rc: RealmCtx, cross: number, u: RealmUnit): void {
  const realm = rc.s.save.game.realm, c = realm.crosses.items[cross];
  const idx = unitIndex(rc.s, u);
  if (idx >= 0 && !c.units.ids.includes(idx)) c.units.ids.push(idx);
  u.fields[F.x] = c.fields[0]; u.fields[F.y] = c.fields[1];
  setCross(u, cross);
  setProvince(rc.s, u, c.province);
}
/** FUN_08128830 — стоять в городе (GoTown, Wait): «своя сторона» = видимость провинции города; точка = город + (0, 0) 📖. */
function keep(rc: RealmCtx, cross: number, u: RealmUnit): void {
  const realm = rc.s.save.game.realm, c = realm.crosses.items[cross];
  u.fields[F.ownSide] = realm.provinces.items[c.province].unk40a30;
  u.fields[F.x] = c.fields[0]; u.fields[F.y] = c.fields[1];
}

/** FUN_08129580: «своя сторона» — владелец города на половине дороги, где отряд, — игрок; точка = точка дороги 📖. */
function onRoad(rc: RealmCtx, ri: number, it: { unit: number; point: number[] }): void {
  const realm = rc.s.save.game.realm, road = realm.roads.items[ri], u = realm.realmUnits.items[it.unit];
  const side = (it.point[0] >>> 0) < (road.fields[RF.mid] >>> 0) ? road.fields[RF.a] : road.fields[RF.b];
  u.fields[F.ownSide] = realm.provinces.items[realm.crosses.items[side].province].owner === rc.s.save.game.playerTribe ? 1 : 0;
  const pt = roadPoint(road, it.point[0]);
  u.fields[F.x] = pt.x; u.fields[F.y] = pt.y;
}

/** Road_SetUnitPos 0x8129720: позиция; «осталось» (+0x49) = поз. (шаг < 1) или точек − поз.; проход середины отрядом
 *  игрока — провинция отряда = провинция города на новой половине 📖. */
function setPos(rc: RealmCtx, ri: number, it: { unit: number; point: number[] }, pos: number): void {
  const realm = rc.s.save.game.realm, road = realm.roads.items[ri], u = realm.realmUnits.items[it.unit];
  const old = it.point[0];
  it.point[0] = pos >>> 0;
  u.fields[F.roadLeft] = (it.point[1] | 0) < 1 ? it.point[0] : (roadPoints(road) - it.point[0]) >>> 0;
  if (old === road.fields[RF.mid] && unitTribe(u) === rc.s.save.game.playerTribe) {
    const side = (pos >>> 0) < (road.fields[RF.mid] >>> 0) ? road.fields[RF.a] : road.fields[RF.b];
    setProvince(rc.s, u, realm.crosses.items[side].province);
  }
}

/** cCross::UnitGo FUN_08128a30 + cRoad::AddNewUnit FUN_081295f0: отряд выходит из города на дорогу к соседу `next`;
 *  провинция отряда — провинция города выхода; с конца A — позиция 0, шаг +1; с конца B — последняя точка, шаг −1 и
 *  точка/сторона сразу 📖. */
function goOut(rc: RealmCtx, from: number, u: RealmUnit, next: number): void {
  const realm = rc.s.save.game.realm;
  const ri = roadBetween(realm, from, next);
  if (ri < 0) throw new Error(`cCross::UnitGo : Town not found (town ${String(from)}, neighbour ${String(next)})`);
  const road = realm.roads.items[ri];
  setProvince(rc.s, u, realm.crosses.items[from].province);
  const unit = unitIndex(rc.s, u);
  if (from === road.fields[RF.a]) road.units.items.push({ unit, point: [0, 1] });
  else {
    const it = { unit, point: [roadPoints(road) - 1, NEG1] };
    road.units.items.push(it);
    onRoad(rc, ri, it);
  }
}
const NEG1 = 0xffffffff; // число: шаг −1 как u32 (поле cRoadUnitItem +0xc)

/** Town_UnitArrives 0x8128b00: город не свой и не союзный — команды → cUCMDEnter (режим 1) этого города; встать в городе 📖. */
function arrive(rc: RealmCtx, cross: number, u: RealmUnit): void {
  const g = rc.s.save.game, owner = g.realm.provinces.items[g.realm.crosses.items[cross].province].owner;
  if (!isSelfOrAllied(g.tribes, unitTribe(u), owner)) {
    u.cmds.items = [newCmd(CMD.enter, cross, ROUTE.enter)];
    u.currentCmd = 0;
  }
  park(rc, cross, u);
}

/** Road_MoveUnits 0x8129870 — сутки дороги: позиция += скорость·шаг; < 1 — пришёл в город A (направление = у A),
 *  позиция 0; < точек − 1 — в пути (точка, сторона); иначе — пришёл в город B 📖. */
export function moveRoad(rc: RealmCtx, ri: number): void {
  const realm = rc.s.save.game.realm, road = realm.roads.items[ri];
  for (let i = 0; i < road.units.items.length; i++) {
    const it = road.units.items[i], u = realm.realmUnits.items[it.unit];
    const pos = (Math.imul(u.fields[F.speed] & U16, it.point[1] | 0) + (it.point[0] | 0)) | 0;
    setPos(rc, ri, it, pos);
    if ((it.point[0] | 0) < 1) {
      u.fields[F.heading] = road.fields[RF.dirA];
      arrive(rc, road.fields[RF.a], u);
      setPos(rc, ri, it, 0);
      onRoad(rc, ri, it);
      road.units.items.splice(i--, 1);
    } else if ((it.point[0] >>> 0) < (roadPoints(road) - 1) >>> 0) {
      onRoad(rc, ri, it);
    } else {
      u.fields[F.heading] = road.fields[RF.dirB];
      arrive(rc, road.fields[RF.b], u);
      road.units.items.splice(i--, 1);
    }
  }
}
const U16 = 0xffff; // число: скорость — u16 (+0x3f)

/** Снять отряд со всех дорог (FUN_08129830 по дорогам — после гибели от голода) 📖. */
export function offRoads(s: GameState, u: RealmUnit): void {
  const idx = unitIndex(s, u);
  for (const r of s.save.game.realm.roads.items) {
    const k = r.units.items.findIndex(it => it.unit === idx);
    if (k >= 0) r.units.items.splice(k, 1);
  }
}

// ------------------------------------------------------------------ гибель отряда

/** FUN_0812d740 / деструктор: отряд из мира; оставшиеся люди — в провинцию 0 (FUN_081d7c50 с провинцией 0 — так в коде)
 *  📖; удаление из коллекции — в конце обхода (RealmCtx.dead). */
export function destroy(rc: RealmCtx, u: RealmUnit): void {
  if (rc.dead.has(u)) return;
  rc.dead.add(u);
  const p0 = rc.s.save.game.realm.provinces.items[0];
  for (const g of u.men.groups) p0.men[g.leader.tribe]?.groups.push(g);
  for (const m of u.men.singles) p0.men[m.tribe]?.singles.push(m);
  u.men = { groups: [], singles: [] };
  u.cmds.items = []; u.currentCmd = 0;
  rc.ctx.emit({ type: 'unitGone', tribe: unitTribe(u) });
}
/** Удалить погибшие отряды из коллекции (индексы дорог, городов и ИИ — правятся). */
export function sweep(rc: RealmCtx): void {
  if (!rc.dead.size) return;
  const realm = rc.s.save.game.realm;
  for (const u of rc.dead) {
    const i = realm.realmUnits.items.indexOf(u);
    if (i >= 0) removeUnitAt(realm, rc.s.save.game.empireAI, i);
  }
  rc.dead.clear();
}

// ------------------------------------------------------------------ команды отряда

/** Исполнители vslot2 команд (прибыл в город-цель): 0 — отряд уничтожен, 1 — остаётся, 2 — ушёл на дорогу. */
export interface CmdHandlers {
  enter(rc: RealmCtx, u: RealmUnit): number;
  tenting(rc: RealmCtx, u: RealmUnit): number;
  trade(rc: RealmCtx, u: RealmUnit): void;
}

/** FUN_0812cc00 — исполнить текущую команду отряда в городе `cross` 📖. */
export function execUnit(rc: RealmCtx, cross: number, u: RealmUnit, h: CmdHandlers): number {
  if (u.fields[F.army] === 0 && eaters(u) === 0) return 0; // «kikikiki» — пустой отряд
  if (u.currentCmd >= u.cmds.items.length) throw new Error(' No enought command!!');
  const cmd = u.cmds.items[u.currentCmd];
  cmd.unk14 = 1;
  const r = runCmd(rc, cross, u, cmd.cls, h);
  if (u.cmds.items[u.currentCmd] === cmd && cmd.unk14 === 0) u.currentCmd++;
  else if (!u.cmds.items.includes(cmd) && cmd.unk14 === 0) u.currentCmd++; // команды заменены — индекс сдвигается так же ❓
  return r;
}

const LEFT = 2; // число: код «ушёл из города» (FUN_0812cc00 → cCross::vslot2)

function runCmd(rc: RealmCtx, cross: number, u: RealmUnit, cls: string, h: CmdHandlers): number {
  const cmd = u.cmds.items[u.currentCmd];
  if (cls === CMD.wait) { keep(rc, cross, u); return 1; } // cUCMDWait::vslot5 → vslot2 (FUN_0812d830 — сообщение 0xe ❓ нет)
  if (cls === CMD.last) { u.currentCmd = 0; return 1; } // cUnitCMDLast::vslot5 → vslot2: +0xa0 = 0
  if (cmd.unk10 !== u.id) { // FUN_0812a3a0: путь к цели
    const g = rc.s.save.game;
    const rt = routeDays(g.realm, g.tribes, cross, cmd.unk10 - 1, unitTribe(u), cmd.unk4);
    if (rt.next < 0) { cmd.unk14 = 0; u.cmds.items.push(newCmd(CMD.wait, -1)); return 1; }
    goOut(rc, cross, u, rt.next);
    return LEFT; // ушёл на дорогу
  }
  switch (cls) {
    case CMD.goTown: keep(rc, cross, u); cmd.unk14 = 0; return 1;
    case CMD.die: cmd.unk14 = 0; destroy(rc, u); return 0;
    case CMD.tenting: return h.tenting(rc, u);
    case CMD.enter: return h.enter(rc, u);
    case CMD.trade: h.trade(rc, u); cmd.unk14 = 0; return 1;
    default: cmd.unk14 = 0; return 1; // cUnitCMD::vslot2
  }
}

/** cCross::vslot2 0x8128890 — сутки города: по отрядам списка: 0 — снять и уничтожить, 2 — снять (ушёл), 1 — остаётся 📖. */
export function crossDay(rc: RealmCtx, cross: number, h: CmdHandlers): void {
  const realm = rc.s.save.game.realm, c = realm.crosses.items[cross];
  for (let i = 0; i < c.units.ids.length; i++) {
    const u = realm.realmUnits.items[c.units.ids[i]];
    if (!u || rc.dead.has(u)) continue;
    const r = execUnit(rc, cross, u, h);
    if (r === 1) continue;
    c.units.ids.splice(i--, 1);
    if (r === 0) destroy(rc, u);
    else setCross(u, -1);
  }
}

/** Склад отряда — числа для вида и тестов. */
export function unitStore(u: RealmUnit): number[] {
  return Array.from({ length: CARGO_RESOURCES }, (_, r) => storeGet(u, r));
}
