// Метки TD нападающего ИИ (notes-battleai.md §3.5, §3.6, §5.4, §5.5): метки зданий 4, кластеров 1 (цель) / 2 (прочие),
// волна от точки входа к соседству с меткой 1 — центр расстановки группы. Геометрия и сама сетка — шов боя (BattleOps).

import type { BattleOps, Man, ManCell, Province } from '../../core/index.ts';
import { mapCell } from './process.ts';
import type { EnemyCluster } from './state.ts';

const BUILDING_R = 11; // число: радиус метки здания — байт +0x72 (конструктор здания 0x81b5000: := 0xb)
export const MARK_BUILDING = 4, MARK_TARGET = 1, MARK_OTHER = 2; // число: значения меток (0x805f200, 0x8062f10)

/** Метки зданий (по порядку списка): клетка (x, y + h/2), радиус 11, метка 4. */
export function markBuildings(p: Province, ops: BattleOps): void {
  for (const b of p.buildings) ops.mark({ x: b.x, y: b.y + (b.h >>> 1) }, BUILDING_R, MARK_BUILDING);
}

/** MarkEnemy 0x805db20 📖: каждый член — Mark(клетка карты человека, обзор +0xb0 (байт), v). */
export function markEnemy(e: EnemyCluster, v: number, man: (i: number) => Man | null, ops: BattleOps): void {
  for (const n of e.men) { const m = man(n.man); if (m) ops.mark(mapCell({ x: m.x, y: m.y }), ops.vision(m) & 0xff, v); } // число: байт
}

/** Точка расстановки: WaveToMark(клетка карты точки входа) → клетка людей (3X + (~Y & 1), 3Y); нет — null. */
export function waveCenter(entry: ManCell, ops: BattleOps): ManCell | null {
  const p = ops.waveToMark(mapCell(entry));
  return p ? { x: p.x * 3 + (~p.y & 1), y: p.y * 3 } : null; // число: клетка карты = 3 клетки людей
}
