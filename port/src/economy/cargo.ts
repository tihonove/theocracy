// Груз ламы в постройке — этап 48 (замечание 25). cMan_Lama::vslot52 0x8240240 (зовёт cMan::Process каждый кадр открытой
// провинции, до Man_ProcessUserCommand), часть «лама в постройке» (+0xe9 ≠ 0), и Man_DropResource 0x80aaee0 📖 ✅ эталон
// этапа 48 (x25 store: ламы, вошедшие в склад 468, на следующем кадре пустые, запас склада вырос на их груз):
//   • постройка не стройка и не снесена — каждый ресурс груза (0…6), если постройка — склад (vslot40 0xa8), потребляет
//     (vslot18 0x50) или производит (vslot19 0x54) его: сдать весь;
//   • стройка (+0xb8; снесена или нет): needLeft = min(cost, needLeft) (FUN_081be530); дерево и камень — сдать
//     needLeft − stock, если stock < needLeft;
//   • Man_DropResource(r, n): n ≤ груза; место = предел постройки (готовая — +0xae, стройка — Σ cost) − Σ stock[0…5]; меньше
//     n — сдать сколько влезет; груз −= n, Building_PutStock(r, n), vslot3 (картинка груза).
// Первая часть vslot52 (лама без командира не в простое — Man_GoToWork) — не здесь (assumptions этапа 48).
import { cargoShape, type Building, type Man, type Params } from '../core/index.ts';
import { consumes, costOf, isDemolished, isStoreType, produces } from './buildings.ts';
import { R, STORED_RESOURCES } from './ids.ts';
import { limitOf, putStock } from './stock.ts';

const CARGO_SLOTS = 7; // число: +0xb4 — 7 × u16 (цикл vslot52: local_9 < 7)

/** Man_DropResource 0x80aaee0: сдать до n ресурса r в постройку, где стоит лама. Возвращает сданное. */
export function dropResource(m: Man, b: Building, r: number, n: number, p: Params): number {
  let k = Math.min(n, m.cargo[r]);
  let used = 0;
  for (let i = 0; i < STORED_RESOURCES; i++) used += b.stock[i];
  const room = limitOf(b, p) - used;
  if (room < k) k = Math.max(0, room); // ❓ переполненная постройка (room < 0): у оригинала — ushort-перенос, не воспроизводим
  m.cargo[r] -= k;
  putStock(b, r, k, p);
  cargoShape(m);
  return k;
}

/** cMan_Lama::vslot52 — часть «в постройке»: сдать груз (см. шапку). `b` — постройка, где стоит лама (+0xe9). */
export function lamaUnload(m: Man, b: Building, p: Params): void {
  if (!b.underConstruction) {
    if (isDemolished(b)) return;
    for (let r = 0; r < CARGO_SLOTS; r++) {
      if (m.cargo[r] === 0) continue;
      if (isStoreType(b) || consumes(b, r) || produces(b, r)) dropResource(m, b, r, m.cargo[r], p);
    }
    return;
  }
  const cost = costOf(b.type, p);
  for (const r of [R.wood, R.stone]) {
    if (m.cargo[r] === 0) continue;
    for (let i = 0; i < CARGO_SLOTS; i++) b.needLeft[i] = Math.min(cost[i], b.needLeft[i]); // FUN_081be530
    if (b.stock[r] < b.needLeft[r]) dropResource(m, b, r, b.needLeft[r] - b.stock[r], p);
  }
}
