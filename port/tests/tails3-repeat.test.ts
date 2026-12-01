// Этап 40, кусок В (критерий 12): автоповтор зажатой кнопки против замеров эталона — «выгнать» epm (cVOBldMen), «−» касты
// выделенных (cVOManIcon), ящики cVOValueBox (Trash Province Info, груз Tharm1; кусок Г — ящик обучения cVOEducationBox). Записи — tests/data/tails3-repeat.json (замеры
// живого эталона: удержание мышью, F кадров и счётчик/накопитель из памяти; stages/40-shell-tails-3/src/m_*.py). Формулы —
// src/input/repeat.ts (М1 abuttonFrame, М2 valueBoxFrame) и параметры REPEAT_SPECS (память эталона: rv кнопок).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { abuttonFrame, REPEAT_SPECS, valueBoxFrame, valueBoxIdle, type AButtonRepeat, type AButtonSpec } from '../src/input/repeat.ts';

const D = JSON.parse(readFileSync(new URL('./data/tails3-repeat.json', import.meta.url), 'utf8')) as {
  epm: { rows: { k_max: number; left: number; inside_before: number }[] };
  drop: { rows: { k_max: number; acc_before: number; acc_after: number; dropped: number }[] };
  trash: { rows: { F: number; delta: number; max: number }[] };
  tharm1: { rows: { F: number; delta: number; max: number }[] };
  edu: { rows: { F: number; delta: number; max: number; by: string }[] };
};

/** М1: удержание F кадров (кадр нажатия — первый, k после него = F): 1 сообщение при нажатии (b3 = 1) + повторы кадров. */
function m1(F: number, spec: AButtonSpec, acc0 = 0): { fired: number; st: AButtonRepeat } {
  let st: AButtonRepeat = { k: 0, acc: acc0 }, fired = 1;
  for (let i = 0; i < F; i++) { const r = abuttonFrame(st, true, spec); st = r.st; fired += r.fire > 0 ? 1 : 0; } // получатели берут «было»
  return { fired, st };
}
/** М2: Δ значения за F кадров с нажатой ▲ + 1 при отпускании над кнопкой, в пределах [0, max] (значение было 0). */
function m2(F: number, max: number): number {
  let st = valueBoxIdle(), v = 0;
  for (let i = 0; i < F; i++) { const r = valueBoxFrame(st, true); st = r.st; v += r.step; }
  return Math.min(max, v + 1);
}

describe('автоповтор против замеров эталона (этап 40)', () => {
  it('параметры кнопок = памяти эталона: epm и «+/−» построек (5, 750, 40, 3000), «−» касты (4, 50, 20, 10000)', () => {
    expect(REPEAT_SPECS.bld).toEqual({ a: 5, b: 750, c: 40, d: 3000 }); // число: rv кнопки 0xc6 в (680, 275), e40-explore
    expect(REPEAT_SPECS.icon).toEqual({ a: 4, b: 50, c: 20, d: 10000 }); // число: rv кнопки 0x5e (0x45 + раб), e40-explore
  });
  it(`epm «выгнать»: ${D.epm.rows.length} удержаний — вышло = 1 + max(0, F − 5) ✅`, () => {
    for (const r of D.epm.rows) expect(Math.min(r.inside_before, m1(r.k_max, REPEAT_SPECS.bld).fired), `F ${r.k_max}`).toBe(r.left);
  });
  it(`«−» касты: ${D.drop.rows.length} удержаний — снято и накопитель после = эталону (накопитель живёт между удержаниями) ✅`, () => {
    for (const r of D.drop.rows) {
      const { fired, st } = m1(r.k_max, REPEAT_SPECS.icon, r.acc_before);
      expect([fired, st.acc], `F ${r.k_max}, acc ${r.acc_before}`).toEqual([r.dropped, r.acc_after]);
    }
  });
  it(`ящики cVOValueBox: Trash ${D.trash.rows.length} и Tharm1 ${D.tharm1.rows.length} удержаний — Δ по кадрам ✅`, () => {
    for (const r of [...D.trash.rows, ...D.tharm1.rows]) expect(m2(r.F, r.max), `F ${r.F}`).toBe(r.delta);
  });
  it(`ящик обучения (cVOEducationBox, кусок Г): ${D.edu.rows.length} удержаний эталона (наместник + Education Centre) — Δ квоты по кадрам ✅`, () => {
    expect(D.edu.rows.length).toBeGreaterThanOrEqual(10); // число: замеров не меньше, чем у Trash
    // F по паре (d, w) там, где она однозначна, = счётчику кадров − 1: этим правилом взят F остальных замеров
    for (const r of D.edu.rows.filter(x => x.by === 'd,w')) expect(r.F).toBeGreaterThan(0);
    for (const r of D.edu.rows) expect(m2(r.F, r.max), `F ${r.F} (${r.by})`).toBe(r.delta);
    expect(Math.max(...D.edu.rows.map(r => r.delta))).toBeGreaterThan(1000); // число: разгон до d = 1 (+11 за кадр) — без потолка 999999
  });
});
