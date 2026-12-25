// Подбор магического предмета — mechanics.md §4.3 (userCmd 3: Man_CmdToMan 0x80a8a80 → FUN_080a9ad0: mode 3 PickUpMagicItem,
// status 1, цель — клетка предмета), cMan::Process mode 3 (0x80a1b.. «Illegal man status in mode PickUpMagicItem»), взять —
// FUN_080a8120 (не больше 2), надеть — FUN_080a81f0 (класс предмета cMI_* +4 и маска касты vslot7). Пометки: ✅ / 📖 / ❓.

import type { Man } from '../core/index.ts';
import { isFighter } from './formulas.ts';
import { adjacent } from './fight.ts';
import { manAt } from './grid.ts';
import { ITEM_CLASS, ITEM_MASK } from './itemclass.gen.ts';
import { equipItem, unequipItem } from './items.ts';
import { DOING, MODE, STATUS, liveOf } from './live.ts';
import { fighterFor, goToWork, needRoute, walkToTarget, type MoveCtx } from './move.ts';
import { removeFromGrid } from './grid.ts';

const CASTE_MITEM = 5, CASTE_LAMA = 28, CASTE_JAGUAR = 2; // число: касты: предмет, лама, ягуар (животным — нельзя)
const MAX_ITEMS = 2; // число: предметов у человека не больше 2 (FUN_080a8120)
const CLS_ANY_A = 0x80, CLS_ANY_B = 0x20; // число: классы, которые можно носить вдвоём одного вида (FUN_080a81f0)

/** Предупреждения игроку (cWarningMsg, sdb): warning_animalmitem, _harmlessmitem, _nomitemplace, _notallowedmitem, _mitemonetype. */
export type PickWarning = 'animal' | 'harmless' | 'noPlace' | 'notAllowed' | 'oneType';
function warn(c: MoveCtx, m: Man, w: PickWarning): void {
  if (m.tribe === c.env.playerTribe) c.emit?.({ type: 'itemWarning', province: c.province, man: m.index, warning: w });
}

/** FUN_080a8120 📖: мест нет (2 предмета) — «nomitemplace», не взят; иначе в конец и надеть (equipSlot). Возврат: взят. */
export function takeItem(c: MoveCtx, m: Man, it: NonNullable<NonNullable<Man['mitem']>['item']>): boolean {
  if (m.items.length >= MAX_ITEMS) { warn(c, m, 'noPlace'); return false; }
  m.items.push(it);
  equipSlot(c, m, m.items.length - 1);
  return true;
}

/** FUN_080a81f0(человек, слот) 📖: класс предмета (cMI_* +4) не в маске касты (vtable +0x24, младшие 16 бит) — «notallowed»
 *  (несёт, не надет); надет другой предмет того же класса (кроме 0x80, 0x20) — «mitemonetype»; иначе надеть (cMI vslot1 —
 *  прибавки). Зовут подбор (FUN_080a8120) и окно Character Info (cVOCharPanel::Notify 0x80cb0d0, щелчок по ненадетому — этап 85).
 *  Возврат: надет. */
export function equipSlot(c: MoveCtx, m: Man, slot: number): boolean {
  const it = m.items[slot];
  if (!it || slot >= MAX_ITEMS) return false; // FUN_080a81f0: слот < 2
  const cls = ITEM_CLASS[it.type] ?? 0;
  if (((ITEM_MASK[m.caste] ?? 0) & 0xffff & cls) === 0) { warn(c, m, 'notAllowed'); return false; } // число: маска — младшие 16 бит
  const other = m.items[1 - slot], oc = other ? ITEM_CLASS[other.type] ?? 0 : 0;
  if (other && other.flag && oc !== CLS_ANY_A && oc !== CLS_ANY_B && oc === cls) { warn(c, m, 'oneType'); return false; }
  equipItem(fighterFor(c, m), it, c.env);
  return true;
}

/** Этап 85: щелчок левой (нажатие) по слоту окна Character Info — cVOCharPanel::Notify 0x80cb0d0, сообщение 3 слота 0x5b / 0x5c 📖
 *  ✅ K07/K10/K12/K17: надет (item +2) — снять (item vtable +0x10: прибавки класса и equipped := 0); не надет — FUN_080a81f0
 *  (equipSlot: те же проверки и предупреждения, что у подбора). Пустой слот — ничего. Возврат: состояние изменилось. */
export function toggleItem(c: MoveCtx, m: Man, slot: number): boolean {
  const it = m.items[slot];
  if (!it) return false;
  if (!it.flag) return equipSlot(c, m, slot);
  unequipItem(fighterFor(c, m), it, c.env);
  return true;
}

/** cMan::Process mode 3 📖: status 1 — путь к клетке предмета (раз в 10 кадров), есть — 0; status 0 — в клетке цели
 *  cMitemObj с предметом: не рядом — идти (дошёл — в простой); рядом — лама/ягуар — «animalmitem», не боец — «harmlessmitem»,
 *  иначе взять и убрать предмет с карты (cProvince vslot53, cMitemObj без предмета — Man_Vaporize). Предмета нет — в простой ❓. */
export function pickUp(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt;
  if (rt.status === STATUS.needRoute) { if (needRoute(c, m)) rt.status = STATUS.walk; return; }
  const o = manAt(c.g, mv.destX, mv.destY);
  if (!o || o.caste !== CASTE_MITEM || !o.mitem?.item) { goToWork(c, m); return; }
  if (!adjacent(c, m, o)) { if (walkToTarget(c, m)) goToWork(c, m); return; }
  if (m.caste === CASTE_LAMA || m.caste === CASTE_JAGUAR) warn(c, m, 'animal');
  else if (!isFighter(fighterFor(c, m))) warn(c, m, 'harmless');
  else if (takeItem(c, m, o.mitem.item)) {
    c.emit?.({ type: 'itemPicked', province: c.province, man: m.index, item: o.mitem.item.type, obj: o.index });
    o.mitem.item = null;
    o.doing = DOING.ghost; removeFromGrid(c.g, o);
  }
  goToWork(c, m);
}
export { MODE };

declare module '../core/command.ts' {
  interface CommandMap {
    /** Подобрать предмет (правый щелчок по cMitemObj; команда провинции 0x19 → Man_CmdToMan, userCmd 3): `item` — номер
     *  cMitemObj (племя 9, каста 5); идёт первый из выделенных `men` ❓ (FUN_081c0b20 — выбор не разобран). */
    manPickUp: { tribe: number; province: number; men: number[]; item: number };
    /** Этап 85: снять / надеть предмет слота `slot` (0, 1) человека `man` племени `tribe` — щелчок по слоту окна Character Info
     *  (cVOCharPanel::Notify 0x80cb0d0, сообщение 3; toggleItem). Не трубой: Notify зовёт сразу. */
    itemToggle: { tribe: number; province: number; man: number; slot: number };
    /** Этап 101 (замечание 61): бросить предмет слота `slot` (0, 1) человека `man` — кнопка предмета панели одного
     *  (cVOMagicItemPanel::Notify 0x80d3030, сообщения 0xeb / 0xec → FUN_080a83b0; drop.ts dropItem). Не трубой: Notify зовёт сразу.
     *  Кнопка — view/panels/province/man-extra.ts itemElements. */
    dropItem: { tribe: number; province: number; man: number; slot: number };
  }
  interface EventMap {
    /** Предмет поднят: `obj` (cMitemObj) убран с карты. */
    itemPicked: { province: number; man: number; item: number; obj: number };
    /** Предупреждение подбора (cWarningMsg игроку). */
    itemWarning: { province: number; man: number; warning: PickWarning };
  }
}
