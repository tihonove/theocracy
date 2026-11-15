// Геометрия заклинаний: пиксели клеток людей, обратный перевод, соседи, прямоугольник рамки кадра `.sp0`, сдвиг идущего —
// stages/9-magic/out/mechanics.md §1.3, §7.1 «Общие помощники», areas.md «Общие правила». Всё 📖 по коду.

import type { Man, SpellBody } from '../core/index.ts';
import { SPELL_SPRITES } from './sprites.gen.ts';

export type Pt = { x: number; y: number };
/** Рамка кадра спрайта [x, y, w, h] (cAnimBitmap +0x40). */
export type Frame = readonly [number, number, number, number];

const PX_W = 32, PX_HALF = 16, PX_H = 10; // число: клетка людей 32 × 10 px вида (FUN_081576c0 и копии в классах)
const CELL_DIV = 160; // число: «/0xa0» обратного перевода (8·py ± 5·px)
const K_PY = 8, K_PX = 5; // число: множители обратного перевода
const PCT = 100; // число: проценты кадра шага (FUN_080997e0)
const DOING_WALK = 1; // число: doing 1 — идёт

/** Пиксель клетки людей без сдвига идущего: (32x + 16·(1 − (y & 1)), 10·(y − 1)) 📖 §1.3. */
export function cellPix(x: number, y: number): Pt {
  return { x: PX_W * x + PX_HALF * (1 - (y & 1)), y: PX_H * (y - 1) };
}

/** Клетка пикселя: A = ⌊(8py + 5px)/160⌋, B = ⌊(8py − 5px)/160⌋, x = ⌊(A − B)/2⌋, y = A + B + 1 (деление к −∞) 📖 §1.3. */
export function cellOf(px: number, py: number): Pt {
  const A = Math.floor((K_PY * py + K_PX * px) / CELL_DIV), B = Math.floor((K_PY * py - K_PX * px) / CELL_DIV);
  return { x: Math.floor((A - B) / 2), y: A + B + 1 }; // число: (A − B)/2 к −∞
}

/** Соседи клетки по чётности строки — таблица DAT_085c1060/64 (16 × {dx, dy}, short) 📖 §7.1. */
export const NB: readonly (readonly (readonly [number, number])[])[] = [
  [[0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]], // число: чётная строка
  [[0, -2], [0, -1], [1, 0], [0, 1], [0, 2], [-1, 1], [-1, 0], [-1, -1]], // число: нечётная строка
];
export const nb = (y: number, d: number): readonly [number, number] => NB[y & 1][d & 7]; // число: чётность строки, & 7 — направление

/** Вектор шага по направлению (FUN_080997e0): 0 (0,20), 1 (−16,10), …, 7 (16,10) 📖. */
const DIRV: readonly (readonly [number, number])[] = [[0, 20], [-16, 10], [-32, 0], [-16, -10], [0, -20], [16, -10], [32, 0], [16, 10]]; // число: таблица switch FUN_080997e0

/** Сдвиг идущего FUN_080997e0 📖: только doing 1; k = max(0, (endFrame − frame)·100 − stepAcc) (short); DIRV·k/(endFrame·100) к нулю. */
export function walkOffset(m: Man, body: SpellBody): Pt {
  if (m.doing !== DOING_WALK) return { x: 0, y: 0 };
  const a = body.anim(m);
  let k = (((a.endFrame & 0xff) - (a.frame & 0xff)) * PCT - a.stepAcc) << 16 >> 16; // число: байты кадра, short
  if (k < 0) k = 0;
  const d = (a.endFrame & 0xff) * PCT; // число: байт
  if (!d) return { x: 0, y: 0 };
  const v = DIRV[m.dir & 7]; // число: & 7 — направление
  return { x: Math.trunc((k * v[0]) / d), y: Math.trunc((k * v[1]) / d) };
}

/** Пиксель человека со сдвигом идущего (Man_GetPixel: клетка + FUN_080997e0) 📖. */
export function manPix(m: Man, body: SpellBody): Pt {
  const c = cellPix(m.x, m.y), o = walkOffset(m, body);
  return { x: c.x + o.x, y: c.y + o.y };
}

/** Длина вектора FUN_08157ee0: round(√(dx² + dy²)) (беззнаково, x87 к ближайшему), 0 → 1 📖. */
export function vecLen(dx: number, dy: number): number {
  return Math.round(Math.sqrt((dx * dx + dy * dy) >>> 0)) || 1;
}

/** Клетки прямоугольника между cellOf(P1) и cellOf(P2): внешний цикл x, внутренний y (порядок — для ГСЧ и смертей) 📖 §7.1. */
export function* rectCells(x1: number, y1: number, x2: number, y2: number): Generator<Pt> {
  const a = cellOf(x1, y1), b = cellOf(x2, y2);
  for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) yield { x, y };
}

/** Клетки рамки кадра `f` вокруг точки (px, py) (+ сдвиг dy) — «прямоугольник рамки» areas.md 📖. */
export function frameCells(px: number, py: number, f: Frame, dy = 0): Generator<Pt> {
  return rectCells(px + f[0], py + f[1] + dy, px + f[0] + f[2], py + f[1] + f[3] + dy);
}

/** Рамки кадров анимации заклинания (файл без расширения; таблица из файлов игры — sprites.gen.ts). */
export function spriteFrames(name: string): readonly Frame[] {
  const f = SPELL_SPRITES[name];
  if (!f) throw new Error(`магия: нет анимации ${name}`);
  return f;
}
