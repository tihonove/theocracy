// Идущий человек в провинции рисуется со сдвигом между клетками (этап 18, замечание 1: «люди двигаются дёргано»).
// Оригинал: cMan::Paint 0x8099c00 прибавляет к точке рисования сдвиг идущего FUN_080997e0 — запись эталона
// stages/18-feedback/out/original.md (313 кадров ходьбы на 4 маршрутах, сдвиг спрайта = формула до пикселя ✅).
//   1. По записям оригинала (out/records/*.json): человек той же касты, клетки, направления, с теми же frame/endFrame/stepAcc
//      — порт рисует тот же кадр спрайта в той же точке экрана (центр клетки + замеренный сдвиг).
//   2. Сквозной: приказ идти → по кадрам провинции точка рисования идущего сдвигается на несколько пикселей за кадр, а не
//      прыгает на клетку (32 пикс.).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CASTES } from '../src/core/index.ts';
import { blit, createFrame } from '../src/view/index.ts';
import { cellCenter, MAN_H, MAN_W, manAnim, paintPeople, peopleOnScreen, type Rect } from '../src/view/province/index.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { provRes } from './lib/province-frames.ts';
import { field, frame, put } from './lib/move.ts';

const ROUTES = ['H-s0.4', 'H', 'T-s0.4', 'D-s0.4', 'V-s0.4'];
const RELIABLE = 0.6; // число: «надёжно найден» — совпало ≥ 60 % пикселей (original.md, «Как снималось»)
const WIN: Rect = { x: 0, y: 0, w: 800, h: 600 }; // число: окно — весь кадр
const AT = { x: 400, y: 300 }; // число: центр клетки человека на экране
const WALK = 1; // число: doing 1 — идёт

interface Row { f: number; x: number; y: number; dir: number; doing: number; frame: number; endFrame: number; stepAcc: number; sprite: number; offX: number; offY: number; measX: number; measY: number; match: number }
function rows(route: string): { caste: number; rows: Row[] } {
  const d = JSON.parse(readFileSync(join(repoRoot, `stages/18-feedback/out/records/${route}.json`), 'utf8')) as { caste: number; columns: string[]; frames: number[][] };
  return { caste: d.caste, rows: d.frames.map(r => Object.fromEntries(d.columns.map((c, i) => [c, r[i]])) as unknown as Row) };
}

describe('идущий со сдвигом FUN_080997e0 — по записям оригинала (stages/18-feedback/out/original.md)', () => {
  let total = 0;
  for (const route of ROUTES) {
    it(`маршрут ${route}: кадр спрайта и точка рисования = замер эталона`, async () => {
      const { res } = await provRes();
      const rec = rows(route);
      const walking = rec.rows.filter(r => r.doing === WALK && r.match >= RELIABLE);
      expect(walking.length).toBeGreaterThan(0);
      const bad: string[] = [];
      for (const r of walking) {
        const fl = field();
        const m = put(fl, CASTES[rec.caste], r.x, r.y, 0, r.dir);
        m.doing = WALK;
        const p = fl.s.save.game.realm.provinces.items[fl.province];
        const a = manAnim(m)!;
        await res.load([a.spn, a.idx]);
        const c = cellCenter(r.x, r.y, MAN_W, MAN_H), view = { x: c.x - AT.x + WIN.x, y: c.y - AT.y + WIN.y };
        const got = createFrame();
        paintPeople(got, res, p, view, WIN, { pose: () => ({ step: r.frame, dir: r.dir, endFrame: r.endFrame, stepAcc: r.stepAcc }) });
        const s = res.sprite(a.spn), fr = s.sprite.frames[r.sprite];
        const want = createFrame();
        blit(want, fr, AT.x + r.measX + fr.x, AT.y + r.measY + fr.y, s.pal[0], 'key', WIN);
        let diff = 0;
        for (let i = 0; i < got.px.length; i++) if (got.px[i] !== want.px[i]) diff++;
        if (diff) bad.push(`f${r.f} (${r.x},${r.y}) dir ${r.dir} frame ${r.frame}/${r.endFrame} acc ${r.stepAcc}: замер (${r.measX},${r.measY}), пикселей мимо ${diff}`);
      }
      total += walking.length;
      expect(bad, bad.slice(0, 5).join('\n')).toEqual([]);
    }, 60_000); // число: сотни кадров
  }
  it('всего кадров ходьбы сверено — 313 (original.md, «Сверка»)', () => { expect(total).toBe(313); }); // число: original.md
});

describe('сквозной: приказ идти → идущий сдвигается по кадрам, а не прыгает на клетку', () => {
  for (const [name, dir, to] of [['Spy', 6, { x: 14, y: 20 }], ['Archer', 7, { x: 16, y: 12 }], ['Spearman', 0, { x: 20, y: 10 }]] as const) {
    it(`${name}, направление ${dir}`, () => {
      const fl = field();
      const m = put(fl, name, 20, 20, 0, dir);
      const p = fl.s.save.game.realm.provinces.items[fl.province];
      const view = { x: 0, y: 0 };
      const at = () => peopleOnScreen(p, view, WIN, { pose: combatPose }).find(x => x.man === m)!.c;
      const pts = [at()];
      frame(fl, [{ type: 'manMove', tribe: m.tribe, province: fl.province, men: [m.index], x: to.x, y: to.y }]);
      for (let i = 0; i < 400 && !(m.x === to.x && m.y === to.y && m.doing !== WALK); i++) { pts.push(at()); frame(fl); }
      pts.push(at());
      expect(m.x === to.x && m.y === to.y).toBe(true);
      const steps = pts.slice(1).map((q, i) => Math.max(Math.abs(q.x - pts[i].x), Math.abs(q.y - pts[i].y)));
      const moved = steps.filter(d => d > 0);
      // оригинал: 2–5 пикс. за кадр (original.md п. 4); прыжок на клетку — 32 (горизонталь) / 20 (вертикаль) / 16 (диагональ)
      expect(Math.max(...steps), steps.join(' ')).toBeLessThanOrEqual(6); // число: 5 пикс. за кадр (разведчик) + запас на округление trunc
      const cells = Math.max(Math.abs(m.x - 20), Math.abs(m.y - 20)); // число: клетка старта
      expect(moved.length).toBeGreaterThanOrEqual(3 * cells); // число: шаг — не меньше 3 кадров движения
    });
  }
});
