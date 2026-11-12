// Строка ввода cVOEditRow в окне имени сохранения (этап 14, кусок В; критерии 9, 10): модель и рисование —
// src/view/panels/windows/editrow.ts (libmvos cVOEditRow.c / cEditRow.c, адреса там же; notes/windows-editrow.md).
// 1) правка по коду: Key 0x51190 → cEditRow::Action 0x50900, Raw2Char 0x50b40, SetCursorPos 0x513b0, прокрутка Paint 0x51750;
// 2) кадры эталона: сценарии editrow-s3-built и editrow-s6-year (28 кадров × 2 состояния) прогоняются на AppSession кадр в
//    кадр — весь экран. Яркость курсора — общий счётчик libmvos (+5 на перерисовку, 0…155): эталон снят в случайную фазу,
//    поэтому значение берётся из кадра и проверяется, что оно из ряда 0, 5, …, 155; остальное — 100 %.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createFrame, rgb565, type Frame } from '../src/view/index.ts';
import {
  charWidth, EDIT_FONT, EDIT_MAX, editRowClick, editRowKey, editRowLayout, editRowOf, paintEditRow, pulseNext, raw2char, type EditRow,
} from '../src/view/panels/windows/index.ts';
import type { AppSession } from '../src/app/session.ts';
import { diffArea } from './lib/panel-frames.ts';
import { realmPanelFrame } from './lib/realm-panel-frames.ts';
import { replay, setDir } from './lib/realm-replay.ts';
import { shellRes } from './lib/shell-frames.ts';

const K = { left: 0x35, right: 0x33, bs: 0x36, home: 0x46, end: 0x47, enter: 0x48, ins: 0x61, del: 0x62, a: 12, x: 0x23, one: 2, space: 0x51 }; // число: eKeyCode
const keys = (r: EditRow, ...codes: number[]) => codes.reduce((x, c) => editRowKey(x, c, false).row, r);

describe('cVOEditRow: правка (Key 0x51190 → cEditRow::Action 0x50900)', () => {
  it('operator= — курсор в 0 (опция бит4 = 0), вставка; длина ≤ 40 (FUN_0819d6e0)', () => {
    expect(editRowOf('1419/07/04')).toEqual({ text: '1419/07/04', pos: 0, first: 0, insert: true });
    expect(editRowOf('x'.repeat(50)).text.length).toBe(EDIT_MAX);
    expect(EDIT_MAX).toBe(40);
  });
  it('стрелки, Home/End, BackSpace (перед курсором), Delete (под курсором), вставка/замена (Insert)', () => {
    const r = editRowOf('abc');
    expect(keys(r, K.left).pos).toBe(0);
    expect(keys(r, K.right, K.right, K.right, K.right).pos).toBe(3);
    expect(keys(r, K.end).pos).toBe(3);
    expect(keys(r, K.end, K.home).pos).toBe(0);
    expect(keys(r, K.bs)).toEqual(r);
    expect(keys(r, K.end, K.bs)).toMatchObject({ text: 'ab', pos: 2 });
    expect(keys(r, K.del)).toMatchObject({ text: 'bc', pos: 0 });
    expect(keys(r, K.end, K.del)).toMatchObject({ text: 'abc', pos: 3 });
    expect(keys(r, K.right, K.x)).toMatchObject({ text: 'axbc', pos: 2 });
    expect(keys(r, K.ins, K.right, K.x)).toMatchObject({ text: 'axc', pos: 2, insert: false });
    expect(keys(r, K.ins, K.end, K.x)).toMatchObject({ text: 'abcx', pos: 4 }); // замена в конце — дописывает
    expect(editRowKey(r, K.enter, false)).toEqual({ row: r, enter: true });
  });
  it('предел: вставка при длине 40 — нет; замена при курсоре 40 — нет', () => {
    const full = editRowOf('y'.repeat(40));
    expect(keys(full, K.a).text).toBe(full.text);
    expect(keys({ ...full, insert: false }, K.end, K.a).text).toBe(full.text);
    expect(keys({ ...full, insert: false }, K.a).text).toBe('a' + 'y'.repeat(39));
  });
  it('Raw2Char 0x50b40: цифры, буквы, Shift; знаки; непечатные (стрелки вверх/вниз, F1, Tab) отсекаются', () => {
    expect(String.fromCharCode(raw2char(K.one, false), raw2char(K.one, true), raw2char(K.a, false), raw2char(K.a, true))).toBe('1!aA');
    expect(String.fromCharCode(raw2char(9, true), raw2char(0x4e, true), raw2char(0x4f, true), raw2char(0x43, true), raw2char(K.space, true))).toBe('*.?_ '); // число: 8, '.', '/', '-', пробел
    expect(keys(editRowOf(''), 0x32, 0x34, 0x26, 0x30).text).toBe(''); // число: Up, Down, F1, F11 → 10/9 — не isprint
  });
});

describe('cVOEditRow: ширины, прокрутка (Paint 0x51750), клик (SetCursorPos 0x513b0)', async () => {
  const { res } = await shellRes();
  const font = res.font(EDIT_FONT);
  const W = 0x126; // число: ширина строки окна имени (FUN_0819d6e0)
  it('видимы символы, пока сумма ширин < w − 11; курсор правее края — first сдвигается', () => {
    const long = 'W'.repeat(40);
    const wW = charWidth(font, 0x57); // число: 'W'
    const fit = Math.ceil((W - 11) / wW) - 1; // число: avail = w − 11
    expect(editRowLayout(editRowOf(long), font, W)).toEqual({ first: 0, count: fit });
    const end = editRowLayout({ ...editRowOf(long), pos: 40 }, font, W); // число: курсор в конце
    expect(end.first).toBeGreaterThan(0);
    expect(end.first + end.count).toBe(40);
  });
  it('клик — ближайшая граница; при равенстве — левая', () => {
    const r = editRowOf('ab');
    const wa = charWidth(font, 0x61); // число: 'a'
    expect(editRowClick(r, font, 0, W).pos).toBe(0);
    expect(editRowClick(r, font, wa, W).pos).toBe(1);
    expect(editRowClick(r, font, W - 1, W).pos).toBe(2); // правее текста (в пределах строки)
    expect(editRowClick(r, font, W + 100, W).pos).toBe(r.pos); // число: дальше ширины строки — не ближе начального «лучшего» (w)
    if (wa % 2 === 0) expect(editRowClick(r, font, wa / 2, W).pos).toBe(0);
  });
  it('яркость курсора: 0, 5, …, 155, 0 (32 значения)', () => {
    let v = 0; const seen: number[] = [];
    for (let i = 0; i < 33; i++) { v = pulseNext(v); seen.push(v); } // число: 33 шага — полный круг
    expect(seen.slice(0, 3)).toEqual([5, 10, 15]);
    expect(seen[30]).toBe(155);
    expect(seen[31]).toBe(0);
    expect(new Set(seen).size).toBe(32);
  });
  it('рисование: рамка верх/лево +0x40, низ/право −0x40; курсор 2 × высота «g» в (0, 1) от угла при pos 0', () => {
    const f = createFrame(), bg = createFrame();
    const rect = { x: 253, y: 284, w: W, h: 22 }; // число: строка окна имени (231 + 0x16, 240 + 0x2c)
    paintEditRow(f, res, rect, editRowOf(''), 100); // число: яркость
    paintEditRow(bg, res, rect, { ...editRowOf(''), pos: 0 }, 100); // число: то же
    expect(f.px[(285) * 800 + 253]).toBe(rgb565(100, 100, 100)); // число: курсор (253, 285)
    expect(f.px[(285 + 15) * 800 + 253]).not.toBe(rgb565(100, 100, 100)); // число: высота 15
    expect(font.mft.glyphs[0x67]?.height).toBe(15); // число: 'g'
  });
});

// ---------------------------------------------------------------- кадры эталона
const SETS = ['editrow-s3-built', 'editrow-s6-year'];
const hasSet = (s: string) => existsSync(join(setDir(s), 'run.json'));
const PULSES = Array.from({ length: 32 }, (_, i) => i * 5); // число: 32 значения яркости 0…155

/** Яркость курсора на кадре эталона: пиксель (курсор.x, курсор.y) — серый из ряда 0…155 (null — не из ряда). */
function pulseOf(app: AppSession, ref: { width: number; rgba: Uint8Array }): number | null {
  const row = app.lay.saveLoad.nameRow, font = app.res.font(EDIT_FONT), e = app.shell.nameEdit!;
  let x = row.x;
  for (let i = e.first; i < e.pos; i++) x += charWidth(font, app.shell.saveName!.charCodeAt(i));
  const j = ((row.y + 1) * ref.width + x) * 4; // число: курсор y = строка + 2 − 1; RGBA
  const want = (v: number) => { const c = rgb565(v, v, v); const f = createFrame(1, 1); f.px[0] = c; return f; };
  for (const v of PULSES) {
    const f: Frame = want(v);
    const r = Math.floor((f.px[0] >> 11) * 255 / 31), g = Math.floor(((f.px[0] >> 5) & 0x3f) * 255 / 63); // число: 565 → 8 бит
    if (ref.rgba[j] === r && ref.rgba[j + 1] === g) return v;
  }
  return null;
}

describe('кадры эталона: окно имени, сценарии editrow-* на AppSession — весь экран', () => {
  for (const set of SETS) {
    it.skipIf(!hasSet(set))(`${set}: все кадры окна имени — 100 % (яркость курсора — из кадра, в ряду 0…155)`, async () => {
      const got: string[] = [];
      const pulses: number[] = [];
      await replay(set, s => {
        if (!s.name.startsWith('name-')) return; // save-list, saved, save-list-after — экраны этапа 6 (saveload-view.test.ts)
        const ref = realmPanelFrame(set, s.name);
        const v = pulseOf(s.app, ref);
        expect(v, `${set}/${s.name}: яркость курсора не из ряда 0…155`).not.toBeNull();
        pulses.push(v!);
        s.app.shell = { ...s.app.shell, editPulse: v! };
        const d = diffArea(s.app.render(), ref, { x: 0, y: 0, w: 800, h: 600 });
        expect(d.residual, `${set}/${s.name}: ${JSON.stringify(d.box)}`).toBe(0);
        got.push(s.name);
      });
      expect(got.length).toBe(24); // число: 24 кадра name-* в наборе (save-list, saved, save-list-after — отдельно)
      expect(new Set(pulses).size).toBeGreaterThan(4); // число: курсор «пульсирует» — яркость на кадрах разная ✅
    }, 60000);
  }
});
