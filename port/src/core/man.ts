// Пересчёт характеристик человека — общее для экономики (новый человек, обучение) и боя (опыт, прибавки, удары).
// Перенесено из src/economy/men.ts (этап 8, кусок Б): один Man_RecalcStats на порт.

import { CASTE_PROPS, STAT_CAP, MAX_XP } from './castes.gen.ts';
import type { Man } from './save/index.ts';
import type { Params } from './params/index.ts';

const STATS = 4; // число: HP, ST, ATT, DEF
const HP = 0, ST = 1, ATT = 2, DEF = 3; // число: индексы характеристик
const PCT = 100; // число: проценты
/** Проценты «без командира» (Man_RecalcStats 0x80937f0: FUN_080b7b90(100,100,100,100)). */
export const NO_LEAD_PCT: readonly number[] = [PCT, PCT, PCT, PCT];

/** Man_RecalcStats 0x80937f0 📖 ✅ (сверка этапа 7 со всеми пересчитанными людьми сохранений эталона):
 *  A = nov·q/100 + (vet − nov)·xp/MAX_XP; max = min(A·lp/100 + bonus, CAP); hp, st — доля от старых (old·new/oldMax,
 *  oldMax = 0 → new), обрезка [0, max]; att = maxAtt·(100 − k)·st/maxSt/100 + k·maxAtt/100 (k = ST_ATTACK_PERCENT, у def —
 *  ST_DEFENSE_PERCENT; maxSt = 0 → max), обрезка [0, max]. q — качество племени (cTribe+0x4c, в сохранении Tribe.unkRect;
 *  только в одиночной игре), lp — проценты командира (нет командира или каста-лидер — 100; выбирает вызывающий).
 *  Деления целые (как в коде). Смерть при hp ≤ 0 (Man_Die / заглушка касты 5) — дело вызывающего. */
export function recalcStats(m: Man, quality: readonly number[], params: Params, leadPct: readonly number[] = NO_LEAD_PCT): void {
  const props = CASTE_PROPS[m.casteField];
  if (!props) return;
  const old = { cur: m.cur.slice(), max: m.max.slice() };
  for (let i = 0; i < STATS; i++) {
    const a = Math.trunc((props.novice[i] * quality[i]) / PCT) + Math.trunc(((props.veteran[i] - props.novice[i]) * m.xp) / MAX_XP);
    m.max[i] = Math.min(Math.trunc((a * leadPct[i]) / PCT) + (m.bonus[i] | 0), STAT_CAP[i]);
  }
  for (const i of [HP, ST]) {
    const v = old.max[i] ? Math.trunc((m.max[i] * old.cur[i]) / old.max[i]) : m.max[i];
    m.cur[i] = Math.max(0, Math.min(v, m.max[i]));
  }
  const byStamina = (mx: number, k: number) => Math.max(0, Math.min(mx, m.max[ST] === 0 ? mx
    : Math.trunc(Math.trunc(((PCT - k) * mx * m.cur[ST]) / m.max[ST]) / PCT) + Math.trunc((mx * k) / PCT)));
  m.cur[ATT] = byStamina(m.max[ATT], params.ST_ATTACK_PERCENT);
  m.cur[DEF] = byStamina(m.max[DEF], params.ST_DEFENSE_PERCENT);
}
