// Сдвиг идущего человека между клетками — FUN_080997e0 (📖 код theocracy.real, ✅ запись эталона: 313 кадров ходьбы на
// 4 маршрутах, спрайт нарисован ровно в «центр клетки + сдвиг» — stages/18-feedback/out/original.md).
// Одна формула на порт: её зовут вид (cMan::Paint 0x8099c00 — точка рисования; FUN_0809b6e0 — дальний вид, сдвиг / 5;
// FUN_080991d0 — рамка человека для попадания) и магия (Man_GetPixel — точка заклинания).
//
// Шаг: cProvince::Step переносит человека в новую клетку сразу, а сдвиг рисует его почти в старой и за анимацию шага
// сводит к нулю. Поля шага — живое состояние (в .tsg нет): кадр анимации +0x120, её длина +0x121, накопитель +0x168.

import type { Man } from './save/types.ts';

/** Анимация шага человека: кадр +0x120, длина анимации (endFrame) +0x121, накопитель шага +0x168. */
export interface WalkAnim { frame: number; endFrame: number; stepAcc: number }

/** Вектор от новой клетки к старой по направлению +0xf7 (switch FUN_080997e0), пиксели ближнего вида. */
export const WALK_VECTORS: readonly (readonly [number, number])[] = [
  [0, 20], [-16, 10], [-32, 0], [-16, -10], [0, -20], [16, -10], [32, 0], [16, 10], // число: таблица switch FUN_080997e0
];

const DOING_WALK = 1; // число: cMan.doing +0x11c = 1 — идёт (FUN_080997e0: иначе (0, 0))
const PCT = 100; // число: накопитель шага — 100 на кадр анимации (FUN_080997e0: ·100)

/**
 * FUN_080997e0: не идёт (doing ≠ 1) — (0, 0); иначе k = (endFrame − frame)·100 − stepAcc (байты кадров, 16 бит; k < 0 → 0),
 * сдвиг = V[dir]·k / (endFrame·100) по x и y, деление к нулю (idiv). Длина 0 — (0, 0) (у оригинала деление на 0 не бывает:
 * SetDoing ставит длину ≥ 1).
 */
export function walkShift(m: Pick<Man, 'doing' | 'dir'>, a: WalkAnim): { x: number; y: number } {
  if (m.doing !== DOING_WALK) return { x: 0, y: 0 };
  const e = a.endFrame & 0xff; // число: байт +0x121
  let k = ((e - (a.frame & 0xff)) * PCT - a.stepAcc) << 16 >> 16; // число: байт +0x120, short (16 бит)
  if (k < 0) k = 0;
  const d = e * PCT;
  if (!d) return { x: 0, y: 0 };
  const v = WALK_VECTORS[m.dir & 0xff]; // число: байт +0xf7; вне 0…7 switch не ставит вектор — (0, 0)
  if (!v) return { x: 0, y: 0 };
  return { x: ((k * v[0]) / d) | 0, y: ((k * v[1]) / d) | 0 }; // к нулю, как idiv (и без −0)
}
