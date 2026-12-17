// Клавиши групп и смежные клавиши карты провинции (этап 32, кусок А). Чистый код. Источник — theocracy.real 📖:
//
// Маршрут клавиши (cVOProvinceMap::Notify, событие 8 — keysel.ts provKeyRoute): Ctrl — FUN_081e2120, иначе Alt — FUN_081e1aa0.
// FUN_081e1aa0 (Alt): eKeyCode 2…11 (цифры 1…9, 0) — FUN_081d0e20 → «труба» 7 (племя игрока, набор = код − 2) → FUN_081bf5d0:
//   члены набора по порядку — Add в SelectedMen (cProvince::vslot48 → FUN_081c03f0); выделение НЕ сбрасывается.
//   0x14 (i) — не сетевая игра, выбрана постройка (+0x40e74): при «левый Shift не нажат, правый нажат» (Intuition +0x73 = 0,
//   +0x74 ≠ 0) — Clear; затем одиночки племени игрока — работник (vslot59) с местом работы (vslot58) = выбранной постройке и
//   не внутри постройки (+0xe9) — Add; FUN_081e0460(0x2b).
//   0x51 (пробел) — выделен ровно один: «труба» 0xc с его кастой (+0xb3) → FUN_081d0b30: командиры племени (живые) — их
//   живые подчинённые этой касты, затем сам командир этой касты; затем одиночки этой касты — Add (без Clear).
// FUN_081e2330 (без Alt/Ctrl): eKeyCode 2…11 — Clear (cProvince::vslot18, «труба» 0xf), затем FUN_081d0e20 — «pick» (этап 34).
// FUN_081e2120 (Ctrl): eKeyCode 2…11 — FUN_081d0ed0 → «труба» 6 (набор := выделенные; combat/team.ts manSetStore);
//   0xf (d) — «труба» 0x25 → FUN_081c2ac0: Man_Die каждому выделенному (combat/team.ts menKill);
//   0x45 (Tab) — камера к очередному выделенному (FUN_081bffc0 → FUN_081e74d0): cycleStep / cycleScroll ниже;
//   0x25 (z) при флаге отладки DAT_084c9124 — mouseState 6 (отладка, вне Prophecy).
// FUN_081e2330 (без Alt/Ctrl), case 0x4c (обратная косая черта): выделен ровно один, ведущий строй (FUN_081c0bf0: vtable+0x98) — «труба» 0x2e
//   (шаблон активной сетки, активная сетка: разложить заново) и 0x33 (собрать); printf «ActFormation:%d  Set:%d».

import { IS_LEADER_CASTE, menOf, type Command, type Man, type Province } from '../core/index.ts';
import { manSetMembers } from '../combat/index.ts';
import { provKeyRoute } from './keysel.ts';
import { selAdd, selCompact, type SelSlots } from './selection.ts';

const DIGIT_FIRST = 2, DIGITS = 10; // число: eKeyCode 2…11 — цифры 1…9, 0 (KeyTableConvert); набор = код − 2
const KEY_I = 0x14, KEY_SPACE = 0x51, KEY_D = 0xf, KEY_TAB = 0x45, KEY_BACKSLASH = 0x4c; // число: eKeyCode (KeyTableConvert: i, пробел, d, Tab, обратная косая черта)
const KEY_RETURN = 0x48, KEY_F = 0x11, KEY_H = 0x13; // число: eKeyCode (KeyTableConvert: Return, f, h) — этап 69, FUN_081e2330 case 0x48 / 0x11 / 0x13
const KEY_X = 0x23; // число: eKeyCode x (KeyTableConvert) — этап 69, FUN_081e2330 case 0x23 → «труба» 0x13
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing — не живой (FUN_081d0b30: +0x11c ≠ 2, ≠ 10)

export type GroupKey =
  | { kind: 'recall'; set: number }
  | { kind: 'pick'; set: number }
  | { kind: 'store'; set: number }
  | { kind: 'workers' }
  | { kind: 'sameCaste' }
  | { kind: 'kill' }
  | { kind: 'cycle' }
  | { kind: 'relayout' }
  | { kind: 'tab' }
  | { kind: 'enter' }
  | { kind: 'focus' }
  | { kind: 'hold' }
  | { kind: 'spread' };

/** Что делает клавиша с квалификатором (null — не клавиша групп). */
export function groupKeyOf(code: number, qualifier: number): GroupKey | null {
  const route = provKeyRoute(qualifier);
  const digit = code - DIGIT_FIRST >= 0 && code - DIGIT_FIRST < DIGITS ? code - DIGIT_FIRST : -1;
  if (route === 'alt') {
    if (digit >= 0) return { kind: 'recall', set: digit };
    if (code === KEY_I) return { kind: 'workers' };
    if (code === KEY_SPACE) return { kind: 'sameCaste' };
  }
  if (route === 'ctrl') {
    if (digit >= 0) return { kind: 'store', set: digit };
    if (code === KEY_D) return { kind: 'kill' };
    if (code === KEY_TAB) return { kind: 'cycle' };
  }
  if (route === 'plain' && code === KEY_BACKSLASH) return { kind: 'relayout' };
  // этап 69 (FUN_081e2330, без Alt/Ctrl; Shift не проверяется): Tab — вперёд по выделенным (FUN_081bfe80), Return — к текущему
  // (FUN_081bfd00), f — к среднему выделенных / выбранной постройке (FUN_081c4790), h — «труба» 0x16 всем выделенным
  if (route === 'plain' && code === KEY_TAB) return { kind: 'tab' };
  if (route === 'plain' && code === KEY_RETURN) return { kind: 'enter' };
  if (route === 'plain' && code === KEY_F) return { kind: 'focus' };
  if (route === 'plain' && code === KEY_H) return { kind: 'hold' };
  // этап 69: x — «труба» 0x13 (FUN_081c2b90, рассыпаться — combat/orders.ts spreadMen); кнопка spread панели в дерево не
  // добавлена (cVOCommandPanel InitTree — 3 кнопки), работает только клавиша
  if (route === 'plain' && code === KEY_X) return { kind: 'spread' };
  // этап 34 (замечание 5): FUN_081e2330 (без Alt/Ctrl, до switch): eKeyCode 2…11 — cProvince::vslot18 («труба» 0xf, Clear
  // выделения FUN_081c0840), затем FUN_081d0e20 — набор (как Alt + цифра): выделены ровно члены набора. Shift не проверяется.
  if (route === 'plain' && digit >= 0) return { kind: 'pick', set: digit };
  return null;
}

/** «Труба» 7 (FUN_081bf5d0): Add каждого живого члена набора по порядку к текущему выделению. */
export function recallSlots(p: Province, tribe: number, set: number, slots: readonly (number | null)[]): SelSlots {
  let s: SelSlots = [...slots];
  for (const m of manSetMembers(p, tribe, set)) s = selAdd(s, m, p);
  return s;
}

/** Alt + i (FUN_081e1aa0 case 0x14): работники выбранной постройки. `clear` — «левый Shift отпущен, правый нажат» (Intuition
 *  +0x73 = 0, +0x74 ≠ 0; у порта — событие клавиши rshift, main.ts следит за ShiftLeft/ShiftRight) 📖. Условие окна карты
 *  (+0x88d0 провинции) не разобрано ❓. */
export function workersSlots(p: Province, tribe: number, building: number, slots: readonly (number | null)[], clear: boolean): SelSlots {
  let s: SelSlots = clear ? [] : [...slots];
  for (const m of p.men[tribe]?.singles ?? []) {
    if (m.workBuilding === undefined) continue; // vslot59: работник (cWorker)
    if (m.workBuilding === building && !m.building) s = selAdd(s, m, p);
  }
  return s;
}

const alive = (m: Man): boolean => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;

/** Alt + пробел (FUN_081e1aa0 case 0x51 → «труба» 0xc → FUN_081d0b30): выделен ровно один — Add всех живых его касты. */
export function sameCasteSlots(p: Province, tribe: number, slots: readonly (number | null)[]): SelSlots {
  const sel = selCompact(slots);
  if (sel.length !== 1) return [...slots];
  const one = menOf(p.men[tribe] ?? { groups: [], singles: [] }).find(m => m.index === sel[0]);
  if (!one) return [...slots];
  const caste = one.casteField;
  let s: SelSlots = [...slots];
  for (const g of p.men[tribe]?.groups ?? []) {
    if (!alive(g.leader)) continue;
    if (IS_LEADER_CASTE[g.leader.caste]) for (const m of g.members) if (alive(m) && m.casteField === caste) s = selAdd(s, m, p);
    if (g.leader.casteField === caste) s = selAdd(s, g.leader, p);
  }
  for (const m of p.men[tribe]?.singles ?? []) if (alive(m) && m.casteField === caste) s = selAdd(s, m, p);
  return s;
}

/** Ctrl + Tab, шаг 1 — FUN_081bffc0(cProvince +0x40de4) 📖: выделенных нет — (−1, −1), счётчик не меняется; иначе счётчик
 *  (+0x5c от +0x40de4, т. е. cProvince +0x40e40) := счётчик − 1, меньше нуля — число выделенных − 1; итератор tPtrSet
 *  пропускает пустые ячейки — человек = idx-й из непустых (selCompact). Итог — новый счётчик и клетка человека (+0xeb, +0xed).
 *  Начальное значение счётчика — −1: конструктор SelectedMen FUN_081c0100 (`[0x17] = 0xffffffff`), и каждый SelectedMen.Add
 *  FUN_081c03f0 снова ставит −1 📖 ✅ этап 69 (x69_oracle.py: −1 после рамки, первый Tab — 0); порт — shell.ts TAB_IDX_NONE. */
export function cycleStep(p: Province, tribe: number, slots: readonly (number | null)[], idx: number): { idx: number; cell: { x: number; y: number } } | null {
  const sel = selCompact(slots);
  if (!sel.length) return null;
  let i = idx - 1;
  if (i < 0) i = sel.length - 1;
  const m = menOf(p.men[tribe] ?? { groups: [], singles: [] }).find(x => x.index === sel[i]);
  return m ? { idx: i, cell: { x: m.x, y: m.y } } : { idx: i, cell: { x: -1, y: -1 } };
}

/** Tab, шаг 1 — FUN_081bfe80(cProvince +0x40de4) 📖: выделенных нет — (−1, −1), счётчик не меняется; иначе счётчик (+0x40e40)
 *  := счётчик + 1, не меньше числа выделенных (сравнение без знака) — 0; человек — idx-й из непустых ячеек (selCompact). */
export function tabStep(p: Province, tribe: number, slots: readonly (number | null)[], idx: number): { idx: number; cell: { x: number; y: number } } | null {
  const sel = selCompact(slots);
  if (!sel.length) return null;
  let i = idx + 1;
  if (i < 0 || i >= sel.length) i = 0;
  const m = menOf(p.men[tribe] ?? { groups: [], singles: [] }).find(x => x.index === sel[i]);
  return m ? { idx: i, cell: { x: m.x, y: m.y } } : { idx: i, cell: { x: -1, y: -1 } };
}

/** Return — FUN_081bfd00 📖: выделенных нет — ничего (null); счётчик Tab в [0, n) — его человек, иначе первый; счётчик не
 *  меняется. Итог — клетка человека (+0xeb, +0xed). */
export function enterCell(p: Province, tribe: number, slots: readonly (number | null)[], idx: number): { x: number; y: number } | null {
  const sel = selCompact(slots);
  if (!sel.length) return null;
  const i = idx >= 0 && idx < sel.length ? idx : 0;
  const m = menOf(p.men[tribe] ?? { groups: [], singles: [] }).find(x => x.index === sel[i]);
  return m ? { x: m.x, y: m.y } : null;
}

const BLD_CELL = 3, BLD_HALF_SHIFT = 2; // число: FUN_081e2330 case 0x11 — x·3, (((w + h) >> 2) + y)·3
/** f — FUN_081e2330 case 0x11 📖: FUN_081c4790 — средняя клетка выделенных (сумма +0xeb / +0xed, деление C на число
 *  выделенных); никого (или ровно (0, 0)) — выбранная постройка (+0x1039d): (x·3, ((w + h) >> 2) + y)·3) по полям +0x98…+0xa4;
 *  нет и её — null (камера стоит). */
export function focusCell(p: Province, tribe: number, slots: readonly (number | null)[], building: number | null): { x: number; y: number } | null {
  const all = menOf(p.men[tribe] ?? { groups: [], singles: [] });
  const men = selCompact(slots).map(i => all.find(m => m.index === i)).filter((m): m is Man => !!m);
  let x = 0, y = 0;
  if (men.length) {
    for (const m of men) { x += m.x; y += m.y; }
    x = Math.trunc(x / men.length); y = Math.trunc(y / men.length);
  }
  if (x === 0 && y === 0) {
    const b = building === null ? undefined : p.buildings.find(q => q.index === building);
    if (!b) return null;
    x = b.x * BLD_CELL; y = (((b.w + b.h) >>> BLD_HALF_SHIFT) + b.y) * BLD_CELL;
  }
  return x === 0 && y === 0 ? null : { x, y };
}

const TAB_PX_X = 0x10, TAB_PX_Y = 10; // число: FUN_081e2120 case 0x45 — (X − (c − 1))·0x10, (X + c − 1)·10
const TAB_WIN_SHIFT = 2; // число: FUN_081e74d0 — (ширина/высота окна карты) >> 2
const cDiv = (a: number, b: number): number => Math.trunc(a / b); // деление C (к нулю)

/** Ctrl + Tab, шаг 2 — FUN_081e2120 case 0x45 + FUN_081e74d0 📖: клетка (x, y) → точка мира ближнего вида
 *  X = x + y/2 (y < 0 — (y − 1)/2), c = (y + 1)/2 − x (y + 1 < 0 — y/2 − x); точка ((X − (c − 1))·0x10, (X + c − 1)·10);
 *  в дальнем виде (view ≠ 0) ×cellW2/cellW1 и ×cellH2/cellH1 (дальний / ближний); скорость прокрутки мышью (DAT_084c9fe7/feb):
 *  (точка − камера)/2 − (окно карты >> 2). Дальше её ведёт кадр прокрутки (FUN_081e76e0: камера += скорость, скорость /2) —
 *  камера подходит к центру на человеке. Клетка (−1, −1) — ничего (null). */
export function cycleScroll(cell: { x: number; y: number }, view: { x: number; y: number }, win: { w: number; h: number }, far: boolean,
  near: { cw: number; ch: number }, farScale: { cw: number; ch: number }): { x: number; y: number } | null {
  if (cell.x === -1 && cell.y === -1) return null;
  const { x, y } = cell;
  const X = x + cDiv(y < 0 ? y - 1 : y, 2); // число: FUN_081e2120 — y/2 (y < 0 — (y − 1)/2)
  const c = y + 1 < 0 ? cDiv(y, 2) - x : cDiv(y + 1, 2) - x; // число: FUN_081e2120 — (y + 1)/2 − x
  let px = (X - (c - 1)) * TAB_PX_X, py = (X + c - 1) * TAB_PX_Y;
  if (far) { px = cDiv(farScale.cw * px, near.cw); py = cDiv(farScale.ch * py, near.ch); }
  return { x: cDiv(px - view.x, 2) - (win.w >> TAB_WIN_SHIFT), y: cDiv(py - view.y, 2) - (win.h >> TAB_WIN_SHIFT) }; // число: FUN_081e74d0 — (точка − камера)/2
}

/** Обратная косая черта (FUN_081e2330 case 0x4c): команды «разложить активную сетку по её шаблону и собрать» для единственного выделенного,
 *  ведущего строй; иначе пусто. Шаблон — s16 +0xc сетки, нет сеток — −1. */
export function relayoutCommands(p: Province, tribe: number, province: number, slots: readonly (number | null)[]): Command[] {
  const sel = selCompact(slots);
  if (sel.length !== 1) return [];
  const m = menOf(p.men[tribe] ?? { groups: [], singles: [] }).find(x => x.index === sel[0]);
  if (!m || !IS_LEADER_CASTE[m.caste] || !m.formationLeading) return [];
  const t = m.grids?.tail[m.unk1bc];
  const template = t === undefined ? -1 : (t << 16) >> 16; // число: s16 — сдвиг на 16 бит
  return [{ type: 'teamLayout', tribe, province, leader: m.index, grid: m.unk1bc, template }, { type: 'teamAssemble', tribe, province, leader: m.index }];
}
