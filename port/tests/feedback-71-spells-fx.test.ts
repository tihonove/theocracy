// Этап 71, критерий 3, пачка «частицы и большие» (stages/71-feedback-15/out/spells.md): vslot9 классов Sun5, Moon3, Stars2,
// Nature6, Nature3, Soul1, Soul3 — фазы, точки, кадры, режим, палитра и проверки клетки по декомпиляту каждого класса 📖
// (theocracy.real cSpell_<Класс>.c, адреса — у describe). Юнит без файлов игры (CI): число кадров — таблица рамок sprites.gen.ts.
// Поля «только для вида», добавленные в симуляцию (Stars2 px/py, Nature6 px/py, Soul1 ox/oy/k, Soul3 bx/by/bf), и что они хода
// не меняют — feedback-71-spells-fx-sim.test.ts (нужен init.dat, вне CI).
import { describe, expect, it } from 'vitest';
import {
  moon3Sprites, nature3Sprites, nature6Sprites, soul1Sprites, soul3Sprites, spellFiles, spellSprites, stars2Sprites, sun5Sprites, ufoSprites,
} from '../src/app/magic-view.ts';
import { PHASE, cellPix, spriteFrames, type ActiveSpell } from '../src/magic/index.ts';
import { onGroundCell } from '../src/view/province/missiles.ts';
import type { Province } from '../src/core/index.ts';

const P = { Soul1_EndTime: 23 }; // число: selap Soul1_EndTime (stages/4-balance/out/balance/params.tsv)
const ALL = [PHASE.wait, PHASE.finished, PHASE.act, PHASE.act2, PHASE.end];
function spell(no: number, phase: number, frame: number, extra: Partial<ActiveSpell> = {}): ActiveSpell {
  return { id: 9, no, phase, frame, posX: 1500, posY: 2600, targetX: 1700, targetY: 2800, startX: 1400, startY: 2500, caster: 0, animFrames: 0, data: {}, men: [], ...extra } as unknown as ActiveSpell; // число: точка, цель, пиксель жреца
}
const phasesDrawn = (f: (sp: ActiveSpell) => unknown[], no: number, extra?: Partial<ActiveSpell>) => ALL.filter(ph => f(spell(no, ph, 1, extra)).length > 0);

describe('Sun5 Flash of Sun — cSpell_Sun5::vslot9 0x8260560', () => {
  const data = { delay: [0, -3, 4], ox: [0, 5, -7], oy: [0, -2, 9] }; // число: вспышки
  it('только фаза 3; вспышки с кадром ≥ 0 — в ЦЕЛИ + смещение, кадр = delay, сложение, sun5.raw, клетка под вспышкой', () => {
    expect(phasesDrawn(sun5Sprites, 5, { data })).toEqual([PHASE.act2]); // число: Sun5
    expect(sun5Sprites(spell(5, PHASE.act2, 7, { data }))).toEqual([
      { file: 'data/spell/sun5.sp0', pal: 'data/spell/sun5.raw', mode: 'add', frame: 0, x: 1700, y: 2800, onCell: true },
      { file: 'data/spell/sun5.sp0', pal: 'data/spell/sun5.raw', mode: 'add', frame: 4, x: 1693, y: 2809, onCell: true }, // число: цель + (−7, 9)
    ]);
  });
});

describe('Moon3 White Wind — cSpell_Moon3::vslot9 0x8263bb0', () => {
  const data = { count: 3, d: [31, 0, 30, 2], px: [10, 20, 30, 40], py: [11, 21, 31, 41] }; // число: частицы (4-я — за счётом)
  it('только фаза 2; частицы i < count с возрастом < 31 — moon3.sp0 кадр = возраст в точке частицы, сложение, клетка', () => {
    expect(phasesDrawn(moon3Sprites, 9, { data })).toEqual([PHASE.act]); // число: Moon3
    expect(moon3Sprites(spell(9, PHASE.act, 40, { data }))).toEqual([
      { file: 'data/spell/moon3.sp0', pal: 'data/spell/moon3.raw', mode: 'add', frame: 0, x: 20, y: 21, onCell: true },
      { file: 'data/spell/moon3.sp0', pal: 'data/spell/moon3.raw', mode: 'add', frame: 30, x: 30, y: 31, onCell: true }, // число: последний кадр 30
    ]);
    expect(spriteFrames('moon3')).toHaveLength(31); // число: кадров moon3.sp0 — возраст 0…30
  });
});

describe('Stars2 Cloud of Sparks — cSpell_Stars2::vslot9 0x8267fb0', () => {
  const cnt = [3, 5, 0], px = [1460, 1000, 0], py = [2530, 1000, 0]; // число: счётчики и пиксели чужих
  it('только фаза 3; stars2 кадр frame % 28 + 1 в ПИКСЕЛЕ ЖРЕЦА (startX/Y, каждый кадр), без проверки клетки', () => {
    expect(phasesDrawn(stars2Sprites, 14)).toEqual([PHASE.act2]); // число: Stars2
    expect(stars2Sprites(spell(14, PHASE.act2, 56))[0]).toEqual({ file: 'data/spell/stars2.sp0', pal: 'data/spell/stars2.raw', mode: 'add', frame: 1, x: 1400, y: 2500 }); // число: 56 % 28 + 1
    expect(stars2Sprites(spell(14, PHASE.act2, 27))[0]!.frame).toBe(28); // число: последний кадр 28 (кадр 0 не бывает)
  });
  it('искра — только клетки кольца 0 (цикл оригинала: incb; je → один проход): жрец + (P − жрец)·c/6, y − 10, stars2po, палитра stars2.raw', () => {
    const s = stars2Sprites(spell(14, PHASE.act2, 1, { data: { cnt, px, py } }));
    expect(s).toHaveLength(2); // число: объект + искра клетки 0 (у клетки 1 счётчик 5 — не рисуется)
    expect(s[1]).toEqual({ file: 'data/spell/stars2po.sp0', pal: 'data/spell/stars2.raw', mode: 'add', frame: 0, x: 1430, y: 2505 }); // число: 1400 + 60·3/6, 2500 − 10 + 30·3/6
    expect(stars2Sprites(spell(14, PHASE.act2, 1, { data: { cnt: [0, 5], px, py } }))).toHaveLength(1); // число: c[0] = 0 — без искры
    expect(spellFiles()).toEqual(expect.arrayContaining(['data/spell/stars2po.sp0', 'data/spell/stars2.raw']));
  });
});

describe('Nature6 Yellow Death — cSpell_Nature6::vslot9 0x8271250', () => {
  const data = { count: 2, age: [9, 3, 5], px: [100, 200, 300], py: [110, 210, 310] }; // число: частицы
  it('только фаза 2; частицы i < count — nature6 кадр age % кадров в своей точке, сложение, клетка', () => {
    expect(phasesDrawn(nature6Sprites, 24, { data, animFrames: 7 })).toEqual([PHASE.act]); // число: Nature6, 7 кадров
    expect(nature6Sprites(spell(24, PHASE.act, 50, { data, animFrames: 7 }))).toEqual([
      { file: 'data/spell/nature6.sp0', pal: 'data/spell/nature6.raw', mode: 'add', frame: 2, x: 100, y: 110, onCell: true }, // число: 9 % 7
      { file: 'data/spell/nature6.sp0', pal: 'data/spell/nature6.raw', mode: 'add', frame: 3, x: 200, y: 210, onCell: true },
    ]);
  });
});

describe('Nature3 Sprouting of Roots — cSpell_Nature3::vslot9 0x826de90', () => {
  const data = { cx: 40, cy: 60, dx: [0, 1, -2], dy: [0, -1, 3], cnt: [2, -4, 7], st: [0, 0, 2] }; // число: корни
  it('только фаза 3; корень с кадром ≥ 0 — в пикселе клетки людей (центр + смещение) + (0, 10), ключ, палитра nature3g; клетка — земля', () => {
    expect(phasesDrawn(nature3Sprites, 21, { data })).toEqual([PHASE.act2]); // число: Nature3
    const s = nature3Sprites(spell(21, PHASE.act2, 9, { data }));
    const c0 = cellPix(40, 60), c2 = cellPix(38, 63); // число: клетки корней 0 и 2
    expect(s).toEqual([
      { file: 'data/spell/nature3g.sp0', pal: 'data/spell/nature3g.raw', mode: 'key', frame: 2, x: c0.x, y: c0.y + 10, onCell: true, cellAt: c0, ground: true }, // число: y + 10
      { file: 'data/spell/nature3g.sp0', pal: 'data/spell/nature3g.raw', mode: 'key', frame: 7, x: c2.x, y: c2.y + 10, onCell: true, cellAt: c2, ground: true },
    ]);
  });
  it('корень бьёт (состояние 1) — nature3s, палитра та же nature3g.raw (DAT_08670c50)', () => {
    const [s] = nature3Sprites(spell(21, PHASE.act2, 9, { data: { ...data, cnt: [0], st: [1] } }));
    expect(s).toMatchObject({ file: 'data/spell/nature3s.sp0', pal: 'data/spell/nature3g.raw', frame: 0 });
    expect(spellFiles()).toContain('data/spell/nature3s.sp0');
  });
  it('земля — DAT_084c9320 по байту клетки (1, 2, 3, 6…10), край мира — нет', () => {
    const grid = { w: 60, h: 120 }, flags = new Uint8Array(60 * 120 + 61).fill(2); // число: сетка карты, трава
    const p = cellPix(90, 180); // число: клетка людей в середине карты
    expect(onGroundCell(p.x, p.y, grid, flags)).toBe(true);
    flags.fill(4); // число: тип 4 — нельзя встать
    expect(onGroundCell(p.x, p.y, grid, flags)).toBe(false);
    flags.fill(2);
    const e = cellPix(3, 10); // число: у края (край мира — 17 клеток)
    expect(onGroundCell(e.x, e.y, grid, flags)).toBe(false);
  });
});

describe('Soul1 Daemon of Blood — cSpell_Soul1::vslot9 0x8272340, смещения vslot8 0x8273530', () => {
  const data = { delay: 2, ox: [1, 2, 3, 4, 5, 6], oy: [-15, -9, -3, 3, 9, 15] }; // число: задержка и смещения
  it('6 спрайтов в pos + смещение; кадр: фаза 2 min(frame >> 1, кадр[i]), фаза 3 кадр[i], фаза 4 min((End + 36 + delay − frame) >> 1, кадр[i])', () => {
    expect(phasesDrawn(soul1Sprites, 25, { data })).toEqual([PHASE.act, PHASE.act2, PHASE.end]); // число: Soul1
    const f2 = soul1Sprites(spell(25, PHASE.act, 10, { data }));
    expect(f2.map(s => s.frame)).toEqual([5, 5, 5, 5, 3, 1]); // число: min(5, [6, 8, 7, 5, 3, 1])
    expect(f2[0]).toEqual({ file: 'data/spell/soul1.sp0', pal: 'data/spell/soul1.raw', mode: 'add', frame: 5, x: 1501, y: 2585, onCell: true }); // число: pos + (1, −15)
    expect(soul1Sprites(spell(25, PHASE.act2, 99, { data })).map(s => s.frame)).toEqual([6, 8, 7, 5, 3, 1]); // число: кадры +0x408
    const end = P.Soul1_EndTime + 36 + 2; // число: конец фазы 4
    expect(soul1Sprites(spell(25, PHASE.end, end - 4, { data }), undefined, P).map(s => s.frame)).toEqual([2, 2, 2, 2, 2, 1]); // число: (4 >> 1) = 2
  });
});

describe('Soul3 Charge of Souls — cSpell_Soul3::vslot9 0x8274ad0', () => {
  const data = { total: 3, life: [-1, 0, 22, 5], sx: [1, 2, 3, 4], sy: [5, 6, 7, 8], bx: [100, 200], by: [110, 210], bf: [10, 40] }; // число: души
  const A = { file: 'data/spell/soul3a.sp0', pal: 'data/spell/soul3a.raw', mode: 'add', onCell: true };
  const B = { file: 'data/spell/soul3b.sp0', pal: 'data/spell/soul3b.raw', mode: 'add', onCell: true };
  it('фазы 2–3; души A i < total с 0 ≤ life < 23 — soul3a кадр life в своей точке; затем души B', () => {
    expect(phasesDrawn(soul3Sprites, 27, { data })).toEqual([PHASE.act, PHASE.act2]); // число: Soul3
    expect(soul3Sprites(spell(27, PHASE.act2, 40, { data }))).toEqual([
      { ...A, frame: 0, x: 2, y: 6 }, { ...A, frame: 22, x: 3, y: 7 },
      { ...B, frame: 25, x: 100, y: 110 }, // число: −5 + (40 − 10); душа B1 — −5, ещё не видна
    ]);
  });
  it('душа B — кадр −5 при рождении и +1 за кадр, видна при 0 ≤ кадр < 28 (кадров soul3b)', () => {
    expect(spriteFrames('soul3b')).toHaveLength(28); // число: кадров soul3b.sp0
    const fr = (f: number) => soul3Sprites(spell(27, PHASE.act2, f, { data: { ...data, total: 0 } })).map(x => [x.x, x.frame]);
    expect(fr(14)).toEqual([]); // число: −5 + 4 = −1
    expect(fr(15)).toEqual([[100, 0]]); // число: −5 + 5 = 0
    expect(fr(42)).toEqual([[100, 27]]); // число: последний кадр; B1 ещё −3
    expect(fr(45)).toEqual([[200, 0]]); // число: B0 — 30, уже нет
    expect(spellFiles()).toEqual(expect.arrayContaining(['data/spell/soul3b.sp0', 'data/spell/soul3b.raw']));
  });
});

describe('ufoSprites: Params доходят до Soul1 (угасание фазы 4)', () => {
  it('без Params — кадр[i], с Params — по концу фазы 4', () => {
    const sp = spell(25, PHASE.end, P.Soul1_EndTime + 36, { data: { delay: 0 } }); // число: конец фазы 4
    const p = { men: [], combat: { ufos: [{ spell: sp.id }] }, magic: { spells: [sp] } } as unknown as Province;
    expect(ufoSprites(p).map(s => s.frame)).toEqual([6, 8, 7, 5, 3, 1]); // число: кадры +0x408
    expect(ufoSprites(p, undefined, undefined, P).map(s => s.frame)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(spellSprites(sp, undefined, P)).toHaveLength(6); // число: 6 спрайтов
  });
});
