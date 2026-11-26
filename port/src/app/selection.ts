// Набор выделенных людей провинции — tPtrSet SelectedMen (cProvince +0x40de4, по племени) 📖. Чистый код (этап 24, кусок Е).
//
// Порядок выделенных — порядок ячеек набора: от него зависит порядок откликов на приказ (FUN_081c1c30 обходит ячейки по
// возрастанию, пропуская пустые) ✅ order-1, build-1 этапа 21.
//   Add — FUN_081c03f0: человек не в постройке (FUN_080bb2f0(+0xe9) = 0), не выделен (+0xf8 бит 0x80), живой (HP > 0,
//     действие ≠ 2 и ≠ 10), набор не полон; подчинённый (командир +0xc) с выделенным командиром не добавляется, если его каста
//     не командирская (IS_LEADER_CASTE, .data 0x84c7740); командирская каста — сначала снимает своих выделенных подчинённых
//     (FUN_081c0570 — ячейки пустеют), затем сам — в первую пустую ячейку (дыры от снятых заполняются раньше хвоста).
//   Remove — FUN_081c0570: ячейка пустеет (дыра), хвост не сдвигается.
//   Clear — FUN_081c0840: все ячейки пусты.
// Ёмкость набора — 0x400 (FUN_081c0100(+0x40de4, 0x400) в конструкторе cProvince); «Storage Full» в Prophecy недостижим.
// Порт держит набор в оболочке (ShellState.prov.selSlots; null — пустая ячейка), а флаг 0x80 у людей ставит команда ядра
// manSelect (combat/orders.ts) — её шлёт оболочка при каждой смене состава (shell.ts).

import { IS_LEADER_CASTE, type Man, type Province } from '../core/index.ts';

export const SEL_CAPACITY = 0x400; // число: ёмкость tPtrSet SelectedMen (FUN_081c0100(+0x40de4, 0x400), cProvince ~0x81c…)
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing — не выделяется (FUN_081c03f0: +0x11c ≠ 2, ≠ 10)

/** Ячейки набора: индекс человека (Man.index) или null — пустая. */
export type SelSlots = (number | null)[];

export const selAlive = (m: Man): boolean => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;

/** Выделенные по порядку ячеек (без дыр). */
export const selCompact = (s: readonly (number | null)[]): number[] => s.filter((x): x is number => x !== null);

/** Командир человека (отряд списка его племени) — поле +0xc. */
export function selLeaderOf(p: Province, m: Man): Man | null {
  for (const g of p.men[m.tribe]?.groups ?? []) if (g.members.includes(m)) return g.leader;
  return null;
}

/** Подчинённые командира (+0x10). */
function inferiors(p: Province, m: Man): Man[] {
  return p.men[m.tribe]?.groups.find(g => g.leader === m)?.members ?? [];
}

/** Remove (FUN_081c0570): ячейка человека пустеет. */
export function selRemove(s: readonly (number | null)[], index: number): SelSlots {
  return s.map(x => (x === index ? null : x));
}

/** Add (FUN_081c03f0) — см. шапку. */
export function selAdd(s: readonly (number | null)[], m: Man, p: Province): SelSlots {
  const has = (i: number) => s.includes(i);
  if (m.building !== 0 || has(m.index) || !selAlive(m)) return [...s];
  if (selCompact(s).length >= SEL_CAPACITY) return [...s];
  const lead = IS_LEADER_CASTE[m.casteField] ?? false;
  if (!lead) { const l = selLeaderOf(p, m); if (l && has(l.index)) return [...s]; }
  let out: SelSlots = [...s];
  if (lead) for (const x of inferiors(p, m)) if (out.includes(x.index)) out = selRemove(out, x.index);
  const free = out.indexOf(null);
  if (free >= 0) out[free] = m.index; else out.push(m.index);
  return out;
}

/** Clear, затем Add каждого по порядку (команды 0xb, 8 «трубы» и наборы панелей). */
export function selSet(men: readonly Man[], p: Province): SelSlots {
  let s: SelSlots = [];
  for (const m of men) s = selAdd(s, m, p);
  return s;
}

/** Ячейки, согласованные со списком выделенных: если `slots` (с дырами) даёт тот же список — они, иначе сам список
 *  (кто-то задал выделение списком — Clear + Add по порядку без правил). */
export function selSlotsOf(c: { selectedMen: readonly number[]; selSlots?: SelSlots }): SelSlots {
  const s = c.selSlots;
  if (s) { const k = selCompact(s); if (k.length === c.selectedMen.length && k.every((x, i) => x === c.selectedMen[i])) return s; }
  return [...c.selectedMen];
}

/** Смерть или уход с карты (FUN_081c0570 из смерти/ухода человека — 0x80974d0…, cProvince ~0x81c…): ячейка пустеет. Команды
 *  нет — флаг 0x80 снимает симуляция (combat/fight.ts). `alive` — человек ещё может быть выделен. */
export function selPrune(s: readonly (number | null)[], alive: (index: number) => boolean): SelSlots {
  return s.map(x => (x !== null && !alive(x) ? null : x));
}
