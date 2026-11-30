// Этап 38, строка 20: автоповтор зажатой кнопки мыши — чистые функции слоя ввода (input/repeat.ts, input/buttons.ts).
// Числа — замеры эталона и код оригинала: stages/38-feedback-8/out/research-20.md (§2 механизмы, §4 замеры).
import { describe, expect, it } from 'vitest';
import {
  ABUTTON_BLD, ABUTTON_DEFAULT, abuttonFrame, abuttonIdle, buttonsBoxFrame, buttonsFrame, buttonsIdle, buttonsInput, buttonsRepeatFrame,
  valueBoxFrame, valueBoxIdle, type AButtonSpec, type Region,
} from '../src/input/index.ts';

/** Сообщений за удержание F кадров (кадр нажатия — первый) у кнопки М1: 1 (при нажатии) + повторы. */
function m1Count(F: number, spec: AButtonSpec, acc0 = 0): number {
  let st = { ...abuttonIdle(), acc: acc0 }, n = 1;
  for (let i = 0; i < F; i++) { const o = abuttonFrame(st, true, spec); st = o.st; n += o.fire > 0 ? 1 : 0; }
  return n;
}
/** М2: значение за F кадров удержания + 1 за отпускание над кнопкой (Notify 0x80806a0). */
function m2Total(F: number): number {
  let h = valueBoxIdle(), v = 0;
  for (let i = 0; i < F; i++) { const o = valueBoxFrame(h, true); h = o.st; v += o.step; }
  return v + 1;
}

describe('М1: cVOAButton SetRepeatValues (research-20 §2, §4)', () => {
  it('(5, 750, 40, 3000) — таблица замеров эталона «+ / −» раба (F → сообщений): 30 из 30 по формуле, 29 из 30 по трубе ✅', () => {
    // research-20 §4: «Провинция, «+»/«−» раба», --speed 1 и --speed 0.4. Строка «− 1200» (F = 15): кнопка дала 11 сообщений, в
    // трубу ушло 10 — в стройке было 10 рабов, 11-е «−» никого не нашло (cVOBldMIB::Notify не пишет) — не расхождение повтора.
    const rows: [F: number, msgs: number][] = [
      [2, 1], [2, 1], [3, 1], [3, 1], [5, 1], [4, 1], [6, 2], [6, 2], [9, 5], [9, 5], [15, 11], [15, 11], [25, 21], [25, 21], // число: --speed 1
      [1, 1], [2, 1], [2, 1], [2, 1], [4, 1], [3, 1], [5, 1], [5, 1], [6, 2], [6, 2], [10, 6], [10, 6], [14, 10], [15, 11], [24, 20], [24, 20], // число: --speed 0.4
    ];
    expect(rows).toHaveLength(30);
    for (const [F, msgs] of rows) expect(m1Count(F, ABUTTON_BLD)).toBe(msgs);
    for (let F = 0; F < 60; F++) expect(m1Count(F, ABUTTON_BLD)).toBe(1 + Math.max(0, F - 5)); // число: формула §4
  });
  it('счётчик k: сброс, когда кнопка не нажата; ограничен c; накопитель — сотые', () => {
    let st = abuttonIdle();
    for (let i = 0; i < 50; i++) st = abuttonFrame(st, true, ABUTTON_BLD).st;
    expect(st.k).toBe(ABUTTON_BLD.c + 1); // k > c → k = c, затем k += 1
    expect(abuttonFrame(st, false, ABUTTON_BLD)).toEqual({ st: { ...st, k: 0 }, fire: 0 });
    const idle = abuttonIdle();
    expect(abuttonFrame(idle, false, ABUTTON_BLD).st).toBe(idle);
    // k = 5: acc += 750 → 7 сообщений «за раз» (второе слово), остаток 50 ✅ память эталона: 0 → 14 → 92 → 34… (сотые)
    let s5 = { k: 5, acc: 0 };
    const o = abuttonFrame(s5, true, ABUTTON_BLD);
    expect(o).toEqual({ st: { k: 6, acc: 50 }, fire: 7 });
    s5 = { k: 40, acc: 0 }; // число: k = c — b + (c − a)·(d − b)/(c − a) = d
    expect(abuttonFrame(s5, true, ABUTTON_BLD).fire).toBe(30);
  });
  it('(4, 50, 20, 10000) — cVOManIcon «−»: на k = 4 сообщение только при остатке ≥ 50 📖', () => {
    expect(ABUTTON_DEFAULT).toEqual({ a: 4, b: 50, c: 20, d: 10000 });
    expect(m1Count(4, ABUTTON_DEFAULT)).toBe(1);
    expect(m1Count(5, ABUTTON_DEFAULT)).toBe(1); // k = 4: acc 0 + 50 — не > 99
    expect(m1Count(5, ABUTTON_DEFAULT, 50)).toBe(2); // остаток 50 от прошлого удержания: 100 → сообщение
    expect(m1Count(6, ABUTTON_DEFAULT)).toBe(2); // k = 5: 50 + 50 + 618 → сообщение
    for (let F = 6; F < 40; F++) expect(m1Count(F, ABUTTON_DEFAULT)).toBe(1 + (F - 5)); // число: каждый кадр с k = 5
  });
});

describe('М2: cVOValueBox::vslot2 0x8080740 (research-20 §2, §4)', () => {
  it('последовательность d и шагов — как прочитано из памяти эталона (s1 ▲ 2000 мс) ✅', () => {
    let h = valueBoxIdle();
    const ds: number[] = [], steps: number[] = [], at: number[] = [];
    for (let f = 1; f <= 45; f++) {
      const o = valueBoxFrame(h, true);
      if (o.step) { ds.push(o.st.d); steps.push(o.step); at.push(f); }
      h = o.st;
    }
    expect(ds.slice(0, 19)).toEqual([36, 32, 28, 25, 22, 19, 17, 15, 13, 11, 9, 8, 7, 6, 5, 4, 3, 2, 1]); // число: §2
    expect(at.slice(0, 5)).toEqual([5, 9, 13, 16, 19]); // число: кадры шагов +1 (кадр нажатия — 1-й): первый — на 5-м
    expect(steps.slice(0, 5)).toEqual([1, 1, 1, 1, 1]);
    expect(at.slice(5, 10)).toEqual([22, 24, 26, 28, 30]); // число: +2 через кадр
    expect(steps.slice(5, 10)).toEqual([2, 2, 2, 2, 2]);
    expect(at.slice(10, 14)).toEqual([32, 33, 34, 35]); // число: +3 каждый кадр
    expect(steps.slice(14, 19)).toEqual([4, 5, 6, 7, 11]); // число: 36…40-й кадры: +4, +5, +6, +7, с 40-го +11
    expect(at.slice(14, 19)).toEqual([36, 37, 38, 39, 40]);
    expect(steps.slice(19)).toEqual(Array(5).fill(11));
  });
  it('сумма за F кадров + 1 отпускания: 1…4 → 1; 5 → 2; 10 → 3; 20 → 6; 30 → 16; 40 → 61; дальше 61 + 11·(F − 40) ✅', () => {
    for (const F of [1, 2, 3, 4]) expect(m2Total(F)).toBe(1);
    expect([5, 10, 20, 30, 40].map(m2Total)).toEqual([2, 3, 6, 16, 61]); // число: §2
    for (const F of [41, 100, 712, 1820]) expect(m2Total(F)).toBe(61 + 11 * (F - 40)); // число: §2
  });
  it('таблица Realm Storage ▲ (кадры с нажатой ▲ → Δ): 6 из 10 точно, 4 — ±11 = один кадр опроса памяти ✅', () => {
    // research-20 §4: кадр Realm 0,86 мс, кадры считаны опросом 0,7 мс — граница ±1 кадр (11 = шаг кадра после 40-го)
    const rows: [F: number, delta: number][] = [[102, 743], [174, 1535], [256, 2426], [442, 4483], [712, 7442], [1110, 11831], [1820, 19641], [105, 765], [277, 2679], [934, 9884]]; // число: §4
    let exact = 0;
    for (const [F, d] of rows) {
      const diff = d - m2Total(F);
      expect([0, 11, -11]).toContain(diff);
      if (!diff) exact++;
    }
    expect(exact).toBe(5); // число: 102, 174, 442, 1110, 1820
  });
  it('не нажата — покой (d = 40, w = 4)', () => {
    const o = valueBoxFrame({ d: 7, w: 0 }, false);
    expect(o).toEqual({ st: { d: 40, w: 4 }, step: 0 });
    const i = valueBoxIdle();
    expect(valueBoxFrame(i, false).st).toBe(i);
  });
});

describe('кнопки (input/buttons.ts): сообщение при нажатии, повтор, ящик', () => {
  const R = (id: string, x: number, extra: Partial<Region> = {}): Region => ({ id, rect: { x, y: 0, w: 10, h: 10 }, ...extra });
  const regs = [R('plus', 0, { onPress: true, repeat: 'bld' }), R('plain', 20), R('up', 40, { box: 'b' }), R('down', 60, { box: 'b' })];
  const at = (x: number) => buttonsFrame(buttonsIdle(), x + 1, 1, regs);
  it('b3 = 1: сообщение при нажатии, при отпускании — нет; обычная — при отпускании', () => {
    const d = buttonsInput(at(0), { kind: 'down', x: 1, y: 1, button: 0, qualifier: 0 }, regs);
    expect(d.fired).toEqual(['plus']);
    expect(buttonsInput(d.state, { kind: 'up', x: 1, y: 1, button: 0, qualifier: 0 }, regs).fired).toEqual([]);
    const p = buttonsInput(at(20), { kind: 'down', x: 21, y: 1, button: 0, qualifier: 0 }, regs);
    expect(p.fired).toEqual([]);
    expect(buttonsInput(p.state, { kind: 'up', x: 21, y: 1, button: 0, qualifier: 0 }, regs).fired).toEqual(['plain']);
    expect(buttonsInput(at(0), { kind: 'down', x: 1, y: 1, button: 2, qualifier: 0 }, regs).fired).toEqual([]); // правая — нет
  });
  it('повтор: нажатие + F кадров → 1 + max(0, F − 5); ушли с кнопки — k = 0, вернулись — заново', () => {
    let s = buttonsInput(at(0), { kind: 'down', x: 1, y: 1, button: 0, qualifier: 0 }, regs).state, n = 1;
    for (let i = 0; i < 12; i++) { const r = buttonsRepeatFrame(s, regs); s = r.state; n += r.fired.length; } // число: кадров
    expect(n).toBe(8); // число: 1 + (12 − 5) — research-20 §4 «для порта: 1 с ≈ 12 кадров → 8»
    s = buttonsFrame(s, 21, 1, regs); // ушли (взведена, не в фокусе)
    let r = buttonsRepeatFrame(s, regs);
    expect(r.fired).toEqual([]); expect(r.state.rep).toBeNull();
    s = buttonsFrame(r.state, 1, 1, regs); // вернулись
    for (let i = 0; i < 5; i++) { r = buttonsRepeatFrame(s, regs); s = r.state; expect(r.fired).toEqual([]); } // число: a = 5 кадров снова
    expect(buttonsRepeatFrame(s, regs).fired).toEqual(['plus']);
    expect(buttonsRepeatFrame(buttonsIdle(), regs).state).toEqual(buttonsIdle());
  });
  it('ящик: ▲ и ▼ — один ключ; первый шаг на 5-м кадре; отпустили — покой', () => {
    let s = buttonsInput(at(40), { kind: 'down', x: 41, y: 1, button: 0, qualifier: 0 }, regs).state;
    const steps: number[] = [];
    for (let i = 0; i < 5; i++) { const r = buttonsBoxFrame(s, regs); s = r.state; steps.push(r.step); expect(r.id).toBe('up'); }
    expect(steps).toEqual([0, 0, 0, 0, 1]);
    expect(s.box).toEqual({ key: 'b', d: 36, w: 3 });
    s = buttonsInput(s, { kind: 'up', x: 41, y: 1, button: 0, qualifier: 0 }, regs).state;
    const r = buttonsBoxFrame(s, regs);
    expect(r).toMatchObject({ id: null, step: 0 }); expect(r.state.box).toBeNull();
  });
});
