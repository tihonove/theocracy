import { describe, expect, test } from 'vitest';
import { ByteReader, FormatError, measure, parseStrict } from '../src/reader.ts';

const b = (...x: number[]) => new Uint8Array(x);

describe('ByteReader', () => {
  test('числа little-endian и позиция', () => {
    const r = new ByteReader(b(1, 0, 2, 0, 0, 0, 0xff));
    expect(r.u16()).toBe(1);
    expect(r.u32()).toBe(2);
    expect(r.i8()).toBe(-1);
    expect(r.eof).toBe(true);
  });

  test('покрытие: неучтённые диапазоны и повторы', () => {
    const r = new ByteReader(new Uint8Array(10));
    r.u16();                 // 0..2
    r.seek(5); r.take(2);    // 5..7
    r.bytesAt(6, 2);         // 6..8, байт 6 — дважды
    const c = r.coverage();
    expect(c).toMatchObject({ size: 10, covered: 5, uncovered: 5, overlapped: 1 });
    expect(c.gaps).toEqual([{ start: 2, end: 5 }, { start: 8, end: 10 }]);
  });

  test('parseStrict бросает при остатке, measure — нет', () => {
    const read = (r: ByteReader) => r.u8();
    expect(() => parseStrict(b(1, 2), read)).toThrow(/1 of \d+ bytes not accounted for/);
    expect(measure(b(1, 2), read).coverage.uncovered).toBe(1);
    expect(parseStrict(b(7), read)).toBe(7);
  });

  test('сигнатура, нули, строки, выход за границу', () => {
    const r = new ByteReader(b(0x41, 0x42, 0, 0, 0x43, 0, 0x44));
    r.expectMagic('AB');
    r.zeros(2);
    expect(r.cstr()).toBe('C');
    expect(() => r.u16()).toThrow(FormatError);
    expect(() => new ByteReader(b(1)).expectMagic('X')).toThrow(/signature/);
    expect(() => new ByteReader(b(0, 1)).zeros(2)).toThrow(/zeros/);
  });
});
