// Формула сдвига идущего FUN_080997e0 (core/walk.ts) — stages/18-feedback/out/original.md, «Коротко» п. 2 (📖 код,
// ✅ запись эталона: 313 кадров ходьбы, спрайт ровно в «центр клетки + сдвиг»). Числа таблицы — из записей оригинала
// (out/records/*.json: frame/endFrame/stepAcc → сдвиг замер).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { walkShift, WALK_VECTORS } from '../src/core/index.ts';
import { walkOffset } from '../src/magic/geometry.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';

const W = { doing: 1 }; // число: doing 1 — идёт

describe('walkShift = FUN_080997e0 (original.md п. 2)', () => {
  it('векторы по направлениям 0…7 — от новой клетки к старой (switch FUN_080997e0)', () => {
    expect(WALK_VECTORS).toEqual([[0, 20], [-16, 10], [-32, 0], [-16, -10], [0, -20], [16, -10], [32, 0], [16, 10]]);
  });
  it('таблица из записей эталона ✅ (H-s0.4, T-s0.4, D-s0.4)', () => {
    const t: [number, number, number, number, number, number][] = [ // dir, frame, endFrame, stepAcc, x, y
      [6, 0, 15, 50, 30, 0], [6, 2, 15, 91, 25, 0], [6, 5, 15, 32, 20, 0], [6, 14, 15, 96, 0, 0], // H-s0.4 f88…f94
      [1, 0, 8, 50, -15, 9], [1, 2, 8, 8, -11, 7], [1, 6, 8, 82, -2, 1], // T-s0.4 f89…f93
      [2, 0, 8, 50, -30, 0], [2, 7, 8, 52, -1, 0], // T-s0.4 f111, f120
      [7, 6, 8, 38, 3, 2], [0, 0, 8, 50, 0, 18], [0, 7, 8, 15, 0, 2], [3, 2, 8, 36, -11, -7], [2, 7, 8, 94, 0, 0], // D-s0.4
    ];
    for (const [dir, frame, endFrame, stepAcc, x, y] of t) expect(walkShift({ ...W, dir }, { frame, endFrame, stepAcc })).toEqual({ x, y });
  });
  it('все кадры ходьбы записей: формула = замер, где спрайт найден надёжно', () => {
    let n = 0;
    for (const r of ['H-s0.4', 'H', 'T-s0.4', 'D-s0.4', 'V-s0.4']) {
      const d = JSON.parse(readFileSync(join(repoRoot, `stages/18-feedback/out/records/${r}.json`), 'utf8')) as { columns: string[]; frames: number[][] };
      const col = (k: string) => d.columns.indexOf(k);
      for (const f of d.frames) {
        if (f[col('doing')] !== 1 || f[col('match')] < 0.6) continue; // число: «надёжно» — ≥ 60 % (original.md)
        expect(walkShift({ doing: 1, dir: f[col('dir')] }, { frame: f[col('frame')], endFrame: f[col('endFrame')], stepAcc: f[col('stepAcc')] }))
          .toEqual({ x: f[col('measX')], y: f[col('measY')] });
        n++;
      }
    }
    expect(n).toBe(313); // число: original.md, «Сверка»
  });
  it('не идёт → (0, 0); k < 0 → 0; деление к нулю; 16 бит; длина 0 и направление вне 0…7 → (0, 0) (📖 код)', () => {
    expect(walkShift({ doing: 0, dir: 6 }, { frame: 0, endFrame: 8, stepAcc: 50 })).toEqual({ x: 0, y: 0 });
    expect(walkShift({ doing: 2, dir: 6 }, { frame: 0, endFrame: 8, stepAcc: 50 })).toEqual({ x: 0, y: 0 });
    expect(walkShift({ ...W, dir: 6 }, { frame: 8, endFrame: 8, stepAcc: 30 })).toEqual({ x: 0, y: 0 }); // k = −30 → 0
    expect(walkShift({ ...W, dir: 2 }, { frame: 0, endFrame: 8, stepAcc: 50 })).toEqual({ x: -30, y: 0 }); // −32·750/800 = −30 (к нулю)
    expect(walkShift({ ...W, dir: 1 }, { frame: 0, endFrame: 3, stepAcc: 50 })).toEqual({ x: -13, y: 8 }); // −16·250/300 = −13.3 → −13
    expect(walkShift({ ...W, dir: 6 }, { frame: 0, endFrame: 255, stepAcc: 0 })).toEqual({ x: 32, y: 0 }); // число: 25500 < 32768
    expect(walkShift({ ...W, dir: 6 }, { frame: 0, endFrame: 0, stepAcc: 0 })).toEqual({ x: 0, y: 0 });
    expect(walkShift({ ...W, dir: 9 }, { frame: 0, endFrame: 8, stepAcc: 50 })).toEqual({ x: 0, y: 0 });
  });
  it('магия зовёт ту же формулу (walkOffset через шов body.anim)', () => {
    const m = { doing: 1, dir: 7 } as never, anim = { frame: 2, endFrame: 8, stepAcc: 48 };
    expect(walkOffset(m, { anim: () => anim } as never)).toEqual(walkShift({ doing: 1, dir: 7 }, anim));
  });
});
