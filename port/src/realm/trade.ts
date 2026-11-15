// Караван (trade.md, caravans.md §1) 📖: курса обмена нет — караван возит свои ресурсы между своими провинциями.
//   cUCMDTrade::vslot2 0x812a8f0 — в городе-цели: запас складов провинции (0…5) запоминается; FUN_0812c6e0 — в провинции
//   игрока выгрузить склад отряда (кроме пайков) в склады (лишнее пропадает); UCMDTrade_LoadFood 0x812c7c0 — еда в дорогу
//   и погрузка по флагам «грузить здесь/там» сверх Storage Limit провинции.
//   Маршрут каравана — cTradeVOTharm2 (деструктор): A = провинция отряда, B = цель; команды Trade(A), Trade(B), Last.

import type { RealmUnit } from '../core/index.ts';
import {
  CARGO_RESOURCES, F, rationCorn, rationMeat, setRations, storeFree, storeGet, storePut, storeTake, T, unitTribe,
} from './model.ts';
import { addToStores, storeAmount, storesFree, takeFromStores } from './province.ts';
import { routeDays } from './route.ts';
import type { RealmCtx } from './units.ts';

const MSG_LIMIT = 0x10; // число: сообщение 0x10 (FUN_08069fd0) — запас провинции не выше Storage Limit
const DAYS_MASK = 0x7fffffff; // число: «local_b & 0x7fffffff» (оба флага кормёжки)

/** FUN_0812c6e0 — выгрузка в провинции игрока: ресурс 0…5 склада минус пайки (кукуруза — старшие 16 бит слота 6, мясо —
 *  младшие), не меньше 0 → Province_AddStock(…, 1) (не влезло — пропало) 📖. Возвращает, была ли выгрузка. */
export function unload(rc: RealmCtx, u: RealmUnit): boolean {
  const g = rc.s.save.game, prov = g.realm.provinces.items[u.fields[F.province] - 1];
  if (!prov || prov.owner !== g.playerTribe) return false;
  for (let r = 0; r < CARGO_RESOURCES; r++) {
    let n = storeGet(u, r);
    if (r === 0) n = Math.max(0, n - rationCorn(u));
    else if (r === 1) n = Math.max(0, n - rationMeat(u));
    addToStores(rc.s, prov, r, storeTake(u, r, n));
  }
  return true;
}

/** Сутки пути каравана для еды: маршрут B → A (режим 0), удвоенный; при обоих флагах кормёжки — как есть (& 0x7fffffff) 📖. */
export function caravanDays(rc: RealmCtx, u: RealmUnit): number {
  const g = rc.s.save.game, P = g.realm.provinces.items;
  const a = P[u.tail[T.provA] - 1], b = P[u.tail[T.provB] - 1];
  if (!a || !b) return 0;
  const d = routeDays(g.realm, g.tribes, b.town, a.town, unitTribe(u), 0).days >>> 0;
  return u.tail[T.feedA] && u.tail[T.feedB] ? d & DAYS_MASK : (d * 2) >>> 0; // число: «local_b * 2» — туда и обратно
}

/** Еда в дорогу (UCMDTrade_LoadFood, первая часть) 📖: если город — A с «кормить в A» или B с «кормить в B»:
 *  кукуруза (d/CORNSTRENGTH + 1)·едоки_кукурузы и мясо (d/MEATSTRENGTH + 1)·едоки_мяса — из складов провинции; «оба» —
 *  n = (d/CORNSTRENGTH + 1)·едоки_оба: мясом n·C/M, остаток n − взято·M/C — в счёт кукурузы (не берётся из складов); склад
 *  отряда доводится до этих чисел (только вверх), пайки = (кукуруза, мясо). */
export function loadFood(rc: RealmCtx, u: RealmUnit): void {
  const p = rc.params, prov = rc.s.save.game.realm.provinces.items[u.fields[F.province] - 1];
  const here = u.fields[F.province];
  if (!((here === u.tail[T.provA] && u.tail[T.feedA]) || (here === u.tail[T.provB] && u.tail[T.feedB])) || !prov) return;
  const d = caravanDays(rc, u);
  let corn = 0, meat = 0;
  const cornReq = (Math.trunc(d / p.CORNSTRENGTH) + 1) * u.fields[F.cornEaters];
  if (cornReq > 0) corn = takeFromStores(rc.s, prov, 0, cornReq);
  const meatReq = (Math.trunc(d / p.MEATSTRENGTH) + 1) * u.fields[F.meatEaters];
  if (meatReq > 0) meat = takeFromStores(rc.s, prov, 1, meatReq);
  const both = (Math.trunc(d / p.CORNSTRENGTH) + 1) * u.fields[F.bothEaters];
  if (both > 0) {
    const got = takeFromStores(rc.s, prov, 1, Math.trunc((both * p.CORNSTRENGTH) / p.MEATSTRENGTH));
    meat += got;
    corn += both - Math.trunc(((got * p.MEATSTRENGTH) >>> 0) / p.CORNSTRENGTH);
  }
  if (storeGet(u, 0) < corn) storePut(u, 0, corn - storeGet(u, 0));
  if (storeGet(u, 1) < meat) storePut(u, 1, meat - storeGet(u, 1));
  setRations(u, corn, meat);
}

/** Погрузка (UCMDTrade_LoadFood, вторая часть) 📖: флаги — «здесь» (A) или «там» (B); по кругу, пока свободное место
 *  меняется: каждому отмеченному ресурсу — если Storage Limit провинции (cProvince::vslot75 = +0x40f4c) меньше запомненного
 *  запаса — 1 единица из складов провинции отряда в склад отряда (не влезло — пропала), иначе сообщение 0x10. */
export function loadCargo(rc: RealmCtx, u: RealmUnit, avail: number[]): void {
  const P = rc.s.save.game.realm.provinces.items, prov = P[u.fields[F.province] - 1];
  const atA = u.fields[F.province] === u.tail[T.provA];
  const flags = atA ? u.unk28 : u.unk2e;
  const target = P[(atA ? u.tail[T.provA] : u.tail[T.provB]) - 1];
  if (!prov || !target) return;
  let last = storeFree(u) + 1;
  while (storeFree(u) !== last) {
    last = storeFree(u);
    for (let r = 0; r < CARGO_RESOURCES; r++) {
      if (!flags[r]) continue;
      if ((target.storageLimit[r] >>> 0) < (avail[r] >>> 0)) {
        const n = takeFromStores(rc.s, prov, r, 1);
        avail[r] -= Math.min(avail[r], n);
        storePut(u, r, n);
      } else rc.ctx.emit({ type: 'realmMessage', code: MSG_LIMIT, unit: rc.s.save.game.realm.realmUnits.items.indexOf(u) });
    }
  }
}

// ------------------------------------------------------------------ окно груза Tharm1 (этап 16, кусок Б) 📖
// cTradeVOTharm1::Process 0x82d67b0 (событие кадра 0x40): ящик груза i (cVOValueBox FUN_08080160, значение +0x2c0,
// пределы +0x2c8/+0x2cc; ▲/▼ — Notify 0x80806a0: v ± 1 в пределах) переносит разницу «ящик − груз» между складом отряда
// и складами провинции отряда (this+0x7c = FUN_0812c490(unit) = +0x24), затем ставит ящику значение = груз и новые
// пределы. Отряд на дороге (+0x10 = 0) — переноса нет, пределы = значению (ящики серые, FUN_08080a50).
// Кнопка 0x6f + i (Notify 0x82d61e0): груз ресурса i снимается целиком (FUN_080b8240) — пропадает.

/** FUN_0812cbb0: предел склада отряда +0xc4 = вместимость +0x4e (побочное действие — и в Process). */
function syncCapacity(u: RealmUnit): number {
  u.unkC4 = u.fields[F.capacity] >>> 0;
  return u.unkC4;
}

/** Пределы ящика ресурса r (Process 0x82d67b0): min = max(0, груз − свободно_в_складах_провинции) (знаковое),
 *  max = min(свободно_у_отряда + груз, запас_провинции + груз) (беззнаковое), min = min(min, max) (знаковое). */
export function cargoBounds(rc: RealmCtx, u: RealmUnit, r: number): { value: number; min: number; max: number } {
  syncCapacity(u);
  const value = storeGet(u, r), prov = rc.s.save.game.realm.provinces.items[u.fields[F.province] - 1];
  if (!u.id || !prov) return { value, min: value, max: value };
  const lo = (value - storesFree(prov)) | 0, low = lo < 0 ? 0 : lo;
  const a = (storeFree(u) + value) >>> 0, b = (storeAmount(rc.s, prov, r) + value) >>> 0;
  const max = Math.min(a, b);
  return { value, min: Math.min(low, max), max };
}

/** caravanCargo: ящик ресурса r сдвинут на delta (▲ +1, ▼ −1; v ± n в пределах — Notify 0x80806a0) → перенос разницы
 *  (Process 0x82d67b0): больше — в отряд FUN_080b8200 (до свободного места) и из провинции FUN_081d4770 всю разницу;
 *  меньше — из отряда FUN_080b8240 и в провинцию Province_AddStock(…, 1) (не влезло — пропало). Нет переноса — false. */
export function caravanCargo(rc: RealmCtx, u: RealmUnit, r: number, delta: number): boolean {
  const b = cargoBounds(rc, u, r), prov = rc.s.save.game.realm.provinces.items[u.fields[F.province] - 1];
  if (!u.id || !prov || r < 0 || r >= CARGO_RESOURCES) return false;
  const want = b.value + delta;
  const v = delta > 0 ? (want < b.max ? want : b.max) : (want > b.min ? want : b.min);
  const diff = v - b.value;
  if (diff > 0) { storePut(u, r, diff); takeFromStores(rc.s, prov, r, diff); }
  else if (diff < 0) { storeTake(u, r, -diff); addToStores(rc.s, prov, r, -diff); }
  return true;
}

/** caravanDump: груз ресурса r выброшен (Tharm1::Notify 0x82d61e0, кнопка 0x6f + r). */
export function caravanDump(u: RealmUnit, r: number): boolean {
  if (r < 0 || r >= CARGO_RESOURCES) return false;
  storeTake(u, r, storeGet(u, r));
  return true;
}

/** cUCMDTrade::vslot2 — всё вместе. */
export function tradeCmd(rc: RealmCtx, u: RealmUnit): void {
  const prov = rc.s.save.game.realm.provinces.items[u.fields[F.province] - 1];
  const avail = Array.from({ length: CARGO_RESOURCES }, (_, r) => (prov ? storeAmount(rc.s, prov, r) : 0));
  unload(rc, u);
  loadFood(rc, u);
  loadCargo(rc, u, avail);
}
