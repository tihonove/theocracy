// Люди провинции на уровне сохранения (без тела боя): только счёт живых — то, что нужно Check миссий без расстановки.
// formulas.md, «Слова»: живой — hp (+0x60) > 0 и doing (+0x11c) ∉ {2, 10}; число живых племени — FUN_08147e70 по
// cManList +0x40b98 + 0x30·племя: командиры, их подчинённые и одиночки 📖.

import type { Man, ManList, Province, Tribe, Params } from '../core/index.ts';
import { TRIBES } from './handler.ts';

const HP = 0; // число: Man.cur[0] — HP (+0x60)
const DOING_DYING = 2, DOING_GHOST = 10; // число: значения doing +0x11c (2 — умирает ❓, 10 — призрак)

export const alive = (m: Man): boolean => (m.cur[HP] | 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;

/** FUN_08147e70: живые списка (лидеры, их подчинённые, одиночки). */
export function aliveIn(l: ManList | undefined): number {
  if (!l) return 0;
  let n = 0;
  for (const g of l.groups) { if (alive(g.leader)) n++; for (const m of g.members) if (alive(m)) n++; }
  for (const m of l.singles) if (alive(m)) n++;
  return n;
}

/** Сумма живых племён `tribes` провинции. */
export function aliveOf(p: Province, tribes: Iterable<number>): number {
  let n = 0;
  for (const t of tribes) n += aliveIn(p.men[t]);
  return n;
}

/** Племена 0…`upTo − 1`, кроме перечисленных. */
export function tribesExcept(upTo: number, ...skip: number[]): number[] {
  const out: number[] = [];
  for (let t = 0; t < Math.min(upTo, TRIBES); t++) if (!skip.includes(t)) out.push(t);
  return out;
}

/** Tribe_AddMana 0x815a100 (повтор правила модуля магии src/magic/mana.ts addMana — модули друг друга не видят):
 *  mana[s] += n; больше MAX_MANA (знаковое сравнение) — MAX_MANA; сфера ≥ 5 — ничего 📖. */
export function addMana(t: Tribe, n: number, sphere: number, P: Params): void {
  if (sphere >= t.mana.length) return;
  const v = (t.mana[sphere] + n) | 0;
  t.mana[sphere] = (v > P.MAX_MANA ? P.MAX_MANA : v) >>> 0;
}
