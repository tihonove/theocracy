// Этап 71, замечание 41: запись сохранения на границе роста буфера WriteIo (1 → 2 → 4 МБ).
// Было: u8/u16/u32/i32 брали this.dv до room(), а room() при росте подменяет this.dv — запись шла в старый DataView
// (RangeError), сохранение больших партий (2,3–2,7 МБ) падало. Юнит — без файлов игры; сохранения человека — если есть.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WriteIo } from '../src/core/save/io.ts';
import { readSave, writeSave } from '../src/core/save/index.ts';
import { readAbs, workDir } from './lib/data.ts';

const MB = 1 << 20; // начальный размер буфера WriteIo (io.ts)
const KINDS = [
  { name: 'u8', n: 1, put: (w: WriteIo) => w.u8(0xa5), want: [0xa5] },
  { name: 'u16', n: 2, put: (w: WriteIo) => w.u16(0xbeef), want: [0xef, 0xbe] },
  { name: 'u32', n: 4, put: (w: WriteIo) => w.u32(0xdeadbeef), want: [0xef, 0xbe, 0xad, 0xde] },
  { name: 'i32', n: 4, put: (w: WriteIo) => w.i32(-2), want: [0xfe, 0xff, 0xff, 0xff] },
] as const;

/** Писатель, в котором уже лежит `len` байт (0x11): заполнение кусками, чтобы не держать массив в мегабайты. */
function filled(len: number): WriteIo {
  const w = new WriteIo();
  const chunk = new Array<number>(4096).fill(0x11);
  for (let left = len; left > 0;) { const k = Math.min(left, chunk.length); w.bytes(k, k === chunk.length ? chunk : chunk.slice(0, k)); left -= k; }
  return w;
}

describe('WriteIo: число на границе роста буфера (замечание 41)', () => {
  for (const limit of [MB, 2 * MB, 4 * MB]) for (const kind of KINDS) {
    // back = сколько байт числа ещё помещается в старый буфер: 0 — число начинается ровно на границе, …, n — помещается целиком
    for (let back = 0; back <= kind.n; back++) {
      it(`${kind.name} за ${back} байт до границы ${limit / MB} МБ`, () => {
        const start = limit - back;
        const w = filled(start);
        kind.put(w);
        w.u8(0x7e); // и следующая запись — уже в новом буфере
        const out = w.result();
        expect(out.length).toBe(start + kind.n + 1);
        expect(Array.from(out.subarray(start, start + kind.n))).toEqual(kind.want);
        expect(out[start + kind.n]).toBe(0x7e);
        expect(out[start - 1]).toBe(0x11);
        expect(out[0]).toBe(0x11);
      });
    }
  }
});

const HUMAN = join(workDir(), 'human-saves');
describe('сохранения человека: writeSave(readSave(b)) — те же байты', () => {
  for (let k = 0; k < 10; k++) { // число: слоты 0–9
    const f = join(HUMAN, `save0${k}.tsg`);
    it.skipIf(!existsSync(f))(`save0${k}.tsg`, () => {
      const b = readAbs(f);
      const out = writeSave(readSave(b));
      expect(out.length).toBe(b.length);
      expect(Buffer.compare(Buffer.from(out), Buffer.from(b))).toBe(0);
    });
  }
});
