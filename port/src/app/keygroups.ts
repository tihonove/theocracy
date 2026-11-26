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
// FUN_081e2120 (Ctrl): eKeyCode 2…11 — FUN_081d0ed0 → «труба» 6 (набор := выделенные; combat/team.ts manSetStore);
//   0xf (d) — «труба» 0x25 → FUN_081c2ac0: Man_Die каждому выделенному (combat/team.ts menKill);
//   0x45 (Tab) — центр камеры на очередном выделенном (FUN_081bffc0 → FUN_081e74d0) — в порте не сделан ❓;
//   0x25 (z) при флаге отладки DAT_084c9124 — mouseState 6 (отладка, вне Prophecy).
// FUN_081e2330 (без Alt/Ctrl), case 0x4c (обратная косая черта): выделен ровно один, ведущий строй (FUN_081c0bf0: vtable+0x98) — «труба» 0x2e
//   (шаблон активной сетки, активная сетка: разложить заново) и 0x33 (собрать); printf «ActFormation:%d  Set:%d».

import { IS_LEADER_CASTE, menOf, type Command, type Man, type Province } from '../core/index.ts';
import { manSetMembers } from '../combat/index.ts';
import { provKeyRoute } from './keysel.ts';
import { selAdd, selCompact, type SelSlots } from './selection.ts';

const DIGIT_FIRST = 2, DIGITS = 10; // число: eKeyCode 2…11 — цифры 1…9, 0 (KeyTableConvert); набор = код − 2
const KEY_I = 0x14, KEY_SPACE = 0x51, KEY_D = 0xf, KEY_TAB = 0x45, KEY_BACKSLASH = 0x4c; // число: eKeyCode (KeyTableConvert: i, пробел, d, Tab, обратная косая черта)
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing — не живой (FUN_081d0b30: +0x11c ≠ 2, ≠ 10)

export type GroupKey =
  | { kind: 'recall'; set: number }
  | { kind: 'store'; set: number }
  | { kind: 'workers' }
  | { kind: 'sameCaste' }
  | { kind: 'kill' }
  | { kind: 'cycle' }
  | { kind: 'relayout' };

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
  return null;
}

/** «Труба» 7 (FUN_081bf5d0): Add каждого живого члена набора по порядку к текущему выделению. */
export function recallSlots(p: Province, tribe: number, set: number, slots: readonly (number | null)[]): SelSlots {
  let s: SelSlots = [...slots];
  for (const m of manSetMembers(p, tribe, set)) s = selAdd(s, m, p);
  return s;
}

/** Alt + i (FUN_081e1aa0 case 0x14): работники выбранной постройки. `clear` — «левый Shift отпущен, правый нажат» ❓ (порт не
 *  различает Shift — clear по Shift). */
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
