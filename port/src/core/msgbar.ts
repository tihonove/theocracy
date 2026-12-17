// Этап 68 (замечание 35): очередь сообщений полосы Realm — часть cRealm и .tsg (realm.msgBar, счётчик провинции +0x40aa8).
// Чистые функции над состоянием; их зовут команды ядра realmMsgPost / realmMsgAge / realmMsgRead (step.ts). Текст, шрифт и
// интервал 60 с между сообщениями одного номера — у оболочки (app/realm-msg.ts): симуляция не знает ни локали, ни часов системы.
// Разбор — stages/68-realm-events/out/research.md §1.2–1.3.
//
//   cVOMsgBar +0x88 — сообщения (рост без предела, вытеснения по числу нет), +0xb0 — номер текущего (−1 нет); FUN_0818d720 —
//     в конец и сделать текущим; конструктор cProvMsg 0x818ba80 — счётчик провинции +0x40aa8 += 1.
//   Process полосы 0x818c640 (сообщение 0x40, раз в кадр её экрана): FUN_0818c590 — часы DAT_08646880 += 10 (общие для всех
//     полос), из коллекции убираются сообщения с vslot5: cMsg — срок < часов (0x818c0a0), cProvMsg / cUnitMsg — ещё и +0x24 ≠ 0;
//     убранное с номером ≤ текущего — текущее − 1; удаление cProvMsg (vslot2 0x818bb10) — счётчик провинции − 1 (если коллекция
//     провинций не пуста). Хвост Process: кнопка письма видна, если есть сообщение с +8 ≠ 0 и провинция не открыта.
//   В .tsg срок хранится остатком (срок − часы), поэтому здесь — остаток: «срок < часов» ⇔ остаток < 0 после вычета шага часов.
//   FUN_0818d5f0(полоса Realm, провинция) → cProvMsg::vslot3 0x818fbe0: +0x24 = 1 у сообщений этой провинции (выход в Realm
//     после её посещения, FUN_081fa470); убираются следующим Process.

import type { BarMsg, Realm } from './save/index.ts';
import type { GameState } from './state.ts';

/** Тип сообщения в потоке (FUN_0818cd00). */
export const BAR_MSG = { msg: 0, prov: 1, unit: 2 } as const; // число: типы cMsg, cProvMsg, cUnitMsg (FUN_0818cd00)
/** Поля добавки: cProvMsg [прочитано, провинция, x, y, режим], cUnitMsg [«отряда нет», отряд] (codec MSG_EXTRA). */
export const PROV_EXTRA = { read: 0, province: 1, x: 2, y: 3, mode: 4 } as const; // число: порядок полей cProvMsg::Save 0x818be30
export const UNIT_EXTRA = { gone: 0, unit: 1 } as const; // число: порядок полей cUnitMsg::Save 0x818bef0
/** Текущего нет: +0xb0 = −1 (u32 в потоке). */
export const NO_CURRENT = 0xffffffff; // число: −1 в u32 (FUN_0818c8f0)

const i32 = (x: number): number => x | 0; // число: u32 потока → знаковое (как int у оригинала)
const u32 = (x: number): number => x >>> 0; // число: знаковое → u32 потока

/** Номер текущего (−1 — нет). */
export const msgCurrent = (r: Realm): number => i32(r.msgBar.current);

/** cProvMsg о провинции — сообщение, которое держит её счётчик +0x40aa8. */
const provOf = (m: BarMsg): number | null => (m.type === BAR_MSG.prov ? m.extra[PROV_EXTRA.province] ?? null : null);

/** FUN_0818d720 + конструкторы cProvMsg / cUnitMsg / cMsg: сообщение в конец, оно — текущее; cProvMsg — счётчик провинции + 1. */
export function realmMsgPost(s: GameState, m: BarMsg): void {
  const r = s.save.game.realm, list = r.msgBar.lists[0];
  list.push({ ...m, extra: [...m.extra] });
  r.msgBar.current = u32(list.length - 1);
  const p = provOf(m);
  const pv = p !== null ? r.provinces.items[p] : undefined;
  if (pv) pv.msgCount = u32(pv.msgCount + 1);
}

/** Сообщение уходит из полосы (vslot5 0x818c0a0 / 0x818c040 / 0x818c070): истёк срок или прочитано / отряда нет. */
const gone = (m: BarMsg): boolean => i32(m.left) < 0 || ((m.type === BAR_MSG.prov || m.type === BAR_MSG.unit) && (m.extra[0] ?? 0) !== 0);

/**
 * Process полосы Realm: часы сообщений прошли `by` (+10 за кадр её экрана; после провинции — сколько натикала полоса провинции,
 * часы общие), убрать ушедшие (текущее — по правилу FUN_0818c590), счётчики провинций, кнопка письма (хвост Process; в Realm
 * провинция не открыта).
 */
export function realmMsgAge(s: GameState, by: number): void {
  const r = s.save.game.realm, list = r.msgBar.lists[0];
  let cur = i32(r.msgBar.current);
  for (const m of list) m.left = u32(i32(m.left) - by);
  for (let i = 0; i < list.length;) {
    const m = list[i];
    if (!gone(m)) { i++; continue; }
    if (i <= cur) cur--;
    list.splice(i, 1);
    const p = provOf(m), pv = p !== null && r.provinces.items.length ? r.provinces.items[p] : undefined;
    if (pv) pv.msgCount = u32(i32(pv.msgCount) - 1);
  }
  r.msgBar.current = u32(cur);
  r.msgBar.letterButton = list.some(m => m.history !== 0) ? 1 : 0;
}

/** FUN_0818d5f0 → cProvMsg::vslot3: сообщения провинции прочитаны (уйдут при следующем Process). */
export function realmMsgRead(s: GameState, province: number): void {
  for (const m of s.save.game.realm.msgBar.lists[0]) if (provOf(m) === province) m.extra[PROV_EXTRA.read] = 1;
}

/** FUN_0818d5a0 → cUnitMsg::vslot4: отряда больше нет (+0x24 = 1). */
export function realmMsgUnitGone(s: GameState, unit: number): void {
  for (const m of s.save.game.realm.msgBar.lists[0]) if (m.type === BAR_MSG.unit && m.extra[UNIT_EXTRA.unit] === unit) m.extra[UNIT_EXTRA.gone] = 1;
}
