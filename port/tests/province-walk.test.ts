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
import { cellCenter, MAN_H, MAN_W, manAnim, manAt, manCells, manRect, paintPeople, peopleOnScreen, type Rect } from '../src/view/province/index.ts';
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
        const m = put(fl, CASTES[rec.caste]!, r.x, r.y, 0, r.dir);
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

/** Дословный перевод обхода FUN_08148720 (cProvince.c, readable этапа 4): клетки и точки (local_64, local_60) — от окна. */
function fun08148720(view: { x: number; y: number }, w: number, h: number): [number, number, number, number][] {
  const cw = MAN_W, ch = MAN_H, hw = cw >> 1, hh = ch >> 1, out: [number, number, number, number][] = [];
  const l24 = view.x + hw, l20 = hh + view.y;
  const l34 = Math.floor(l24 / hw), l30 = Math.floor(l20 / hh);
  let l14 = l24 % hw; const l10 = l20 % hh;
  let l2c = Math.floor(l34 / 2), l28 = l30;
  if ((l34 & 1) === 0) {
    if ((l30 & 1) === 0) { if (ch * l14 < cw * l10) { l14 += hw; l28 = l30 + 1; } }
    else if (ch * (hw - l14) < cw * l10) l28 = l30 + 1; else l14 += hw;
  } else if ((l30 & 1) === 0) { if (ch * (hw - l14) < cw * l10) { l2c++; l28 = l30 + 1; } else l14 += hw; }
  else if (ch * l14 < cw * l10) { l14 += hw; l28 = l30 + 1; } else l2c++;
  const lc = l2c - 1;
  const l3c = w + view.x - 1 + hw, l38 = hh + view.y + h - 1 + ch * 3; // число: запас 3·MAN_H
  const l54 = Math.floor(l3c / hw), l50 = Math.floor(l38 / hh), l44 = l3c % hw, l40 = l38 % hh;
  let l4c = Math.floor(l54 / 2), l48 = l50;
  if ((l54 & 1) === 0) {
    if ((l50 & 1) !== 0) { if ((hw - l44) * ch < cw * l40) l48 = l50 + 1; }
    else if (!(cw * l40 <= ch * l44)) l48 = l50 + 1;
  } else if ((l50 & 1) === 0) { if ((hw - l44) * ch < cw * l40) { l4c++; l48 = l50 + 1; } }
  else if (cw * l40 <= ch * l44) l4c++; else l48 = l50 + 1;
  let iv9 = -l14 - hw, l7c = -l10 - hh;
  for (let l74 = l28 - 2; l74 <= l48; l74++) { // число: строка −2
    let l78 = iv9;
    for (let c = lc; c <= l4c; c++) { out.push([c, l74, hw + l78, l7c]); l78 += cw; }
    iv9 += (l74 & 1) === 0 ? -hw : hw; l7c += hh;
  }
  return out;
}

describe('обход окна FUN_08148720 и следствия сдвига', () => {
  it('manCells = дословный обход оригинала (клетки, порядок, точки) при разных камерах', () => {
    for (const view of [{ x: 0, y: 0 }, { x: 100, y: 37 }, { x: 333, y: 251 }, { x: 17, y: 9 }, { x: 3549, y: 1978 }, { x: 31, y: 19 }]) {
      for (const win of [{ x: 0, y: 30, w: 800, h: 546 }, { x: 0, y: 30, w: 640, h: 546 }, { x: 10, y: 0, w: 123, h: 77 }]) {
        const got: [number, number, number, number][] = [];
        manCells(view, win, (x, y, c) => got.push([x, y, c.x - win.x, c.y - win.y]));
        expect(got).toEqual(fun08148720(view, win.w, win.h));
      }
    }
  });
  it('идущий, чья клетка за левым краем окна, сдвигом в окне — рисуется (как у оригинала)', async () => {
    const { res } = await provRes();
    const fl = field();
    const m = put(fl, 'Spy', 20, 20, 0, 6); // идёт влево: старая клетка справа, сдвиг (+30, 0)
    m.doing = WALK;
    const p = fl.s.save.game.realm.provinces.items[fl.province];
    const a = manAnim(m)!;
    await res.load([a.spn, a.idx]);
    const c = cellCenter(20, 20, MAN_W, MAN_H), win: Rect = { x: 100, y: 100, w: 300, h: 200 }; // число: окно внутри кадра
    const view = { x: c.x + 20, y: c.y - 110 }; // число: центр клетки на 20 пикс. левее окна (клетка −36…−4 — целиком за краем); строка 110 — клетка в обходе оригинала
    const pose = () => ({ step: 0, dir: 6, endFrame: 15, stepAcc: 50 }); // число: сдвиг (+30, 0) — H-s0.4 f88
    const f = createFrame();
    paintPeople(f, res, p, view, win, { pose });
    expect(f.px.some(x => x !== 0)).toBe(true);
    const on = peopleOnScreen(p, view, win, { pose }).find(x => x.man === m)!;
    expect(on.c).toEqual({ x: win.x - 20 + 30, y: win.y + 110 }); // число: −20 + сдвиг 30
  });
  it('попадание: рамка идущего — от сдвинутой точки (FUN_080991d0 зовёт FUN_080997e0)', () => {
    const fl = field();
    const m = put(fl, 'Spy', 20, 20, 0, 6);
    m.doing = WALK;
    const p = fl.s.save.game.realm.provinces.items[fl.province];
    const pose = () => ({ step: 0, dir: 6, endFrame: 15, stepAcc: 50 }); // число: сдвиг (+30, 0)
    const c0 = peopleOnScreen(p, { x: 0, y: 0 }, WIN)[0].c, c1 = peopleOnScreen(p, { x: 0, y: 0 }, WIN, { pose })[0].c;
    expect(c1).toEqual({ x: c0.x + 30, y: c0.y }); // число: сдвиг
    const r = manRect(m, c1), pt = { x: r.x + r.w - 2, y: r.y + (r.h >> 1) }; // число: у правого края рамки
    expect(manAt(pt, p, { x: 0, y: 0 }, WIN, { pose })).toBe(m);
    expect(manAt(pt, p, { x: 0, y: 0 }, WIN)).toBeNull();
  });
  it('поза идущего работника, которого ведёт экономика, — из её живого состояния (workWalkAnim)', () => {
    const fl = field();
    const m = put(fl, 'Spy', 20, 20, 0, 6);
    m.doing = WALK;
    m.work = { cmd: null, goal: { x: 10, y: 20 }, stepAcc: 47, frame: 3, speed: 100, leave: false }; // число: живое экономики
    expect(combatPose(m)).toEqual({ step: 3, dir: 6, endFrame: 8, stepAcc: 47 }); // число: E = 8 экономики (❓ её assumptions)
  });
});
