// Этап 59: свой inflate против node:zlib — stored / фиксированный / динамический Хаффман, точное число съеденных байт,
// оборванный и битый поток, предел размера.
import { describe, expect, it } from 'vitest';
import { constants, deflateRawSync } from 'node:zlib';
import { InflateError, inflateRawSync } from '../../src/platform/inflate.ts';
import { cat, enc, rnd } from '../lib/disc-write.ts';

const u8 = (b: Buffer) => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
const text = (n: number) => enc(Array.from({ length: n }, (_, i) => `строка ${i % 97} — ${'abc'.repeat(i % 7)}\n`).join(''));
const samples: [string, Uint8Array][] = [
  ['пусто', new Uint8Array(0)],
  ['один байт', Uint8Array.of(42)],
  ['текст', text(3000)],
  ['случайные', rnd(100_000, 5)],
  ['мало символов', rnd(70_000, 9).map(x => x & 3)],
  ['длинные повторы', cat(...Array.from({ length: 200 }, () => rnd(1000, 1)))],
  ['нули', new Uint8Array(300_000)],
];
/** Биты потока по порядку (младший бит байта — первый). */
const bitsOf = (bits: number[]) => {
  const b = new Uint8Array(Math.ceil(bits.length / 8) + 8);
  bits.forEach((x, i) => { b[i >> 3] |= x << (i & 7); });
  return b;
};
const variants: [string, object][] = [
  ['stored (уровень 0)', { level: 0 }],
  ['фиксированный Хаффман', { strategy: constants.Z_FIXED }],
  ['динамический (по умолчанию)', {}],
  ['уровень 9', { level: 9 }],
  ['только Хаффман', { strategy: constants.Z_HUFFMAN_ONLY }],
  ['RLE', { strategy: constants.Z_RLE }],
];

describe('inflateRawSync против node:zlib', () => {
  for (const [vn, vo] of variants) for (const [sn, data] of samples)
    it(`${vn}: ${sn}`, () => {
      const c = u8(deflateRawSync(data, vo));
      const junk = rnd(37, 3);
      const r = inflateRawSync(cat(c, junk));
      expect(r.used).toBe(c.length); // ровно поток, хвост не тронут
      expect(Buffer.compare(Buffer.from(r.out), Buffer.from(data))).toBe(0);
      const exact = inflateRawSync(c, { size: data.length });
      expect(exact.out.length).toBe(data.length);
    });

  it('потоки подряд: второй начинается там, где кончился первый', () => {
    const a = text(500), b = rnd(5000, 2);
    const ca = u8(deflateRawSync(a)), cb = u8(deflateRawSync(b, { level: 0 }));
    const all = cat(ca, cb);
    const r1 = inflateRawSync(all);
    const r2 = inflateRawSync(all.subarray(r1.used));
    expect(r1.used).toBe(ca.length);
    expect(r2.used).toBe(cb.length);
    expect(Buffer.from(r2.out).equals(Buffer.from(b))).toBe(true);
  });

  it('оборванный поток — InflateError.truncated (на любом месте обрыва)', () => {
    for (const vo of [{ level: 0 }, {}, { strategy: constants.Z_FIXED }]) {
      const c = u8(deflateRawSync(text(2000), vo));
      for (const cut of [1, 3, Math.floor(c.length / 2), c.length - 1]) {
        let err: unknown;
        try { inflateRawSync(c.subarray(0, cut)); } catch (e) { err = e; }
        expect(err).toBeInstanceOf(InflateError);
        expect((err as InflateError).truncated).toBe(true);
      }
    }
    expect(() => inflateRawSync(new Uint8Array(0))).toThrow(/cut off/);
  });

  it('битый поток — InflateError (не truncated)', () => {
    const bad = (b: Uint8Array, re: RegExp) => {
      let err: unknown;
      try { inflateRawSync(b); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(InflateError);
      expect((err as InflateError).truncated).toBe(false);
      expect((err as Error).message).toMatch(re);
    };
    bad(Uint8Array.of(0b111), /unknown block type 3/);
    bad(Uint8Array.of(0b001, 0x00, 0x00, 0x00, 0x00), /stored/); // LEN 0, NLEN 0 — не дополнение
    // фиксированный блок: сразу длина (символ 257, код 0000001) и расстояние 1 (код 00000) — до начала данных
    bad(bitsOf([1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), /before the start/);
    // фиксированный блок: символ длины 286 (код 11000110) и расстояния 30 (11110) — запрещены
    bad(bitsOf([1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0]), /length code/);
    bad(bitsOf([1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0]), /distance code/);
    // испорченная середина динамического потока
    const big = u8(deflateRawSync(text(5000)));
    let failed = 0;
    for (let k = 0; k < 40; k++) {
      const x = big.slice(); x[5 + k * 7] ^= 0xa5;
      try { const r = inflateRawSync(x, { size: text(5000).length }); if (r.out.length !== text(5000).length) failed++; } catch (e) { expect(e).toBeInstanceOf(InflateError); failed++; }
    }
    expect(failed).toBeGreaterThan(30);
  });

  it('динамический блок: ошибки описания кодов', () => {
    // BFINAL=1, BTYPE=2; HLIT=0 (257), HDIST=0 (1), HCLEN=0 (4): длины кодов CL[16,17,18,0] = 0 → нет кодов → «неизвестный код»
    expect(() => inflateRawSync(Uint8Array.of(0b101, 0, 0, 0, 0, 0))).toThrow(InflateError);
    // переполненный код длин: все 19 длин = 1
    const bits: number[] = [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]; // BFINAL, BTYPE=2, HLIT=0, HDIST=0, HCLEN=15 (19)
    for (let i = 0; i < 19; i++) bits.push(1, 0, 0);
    expect(() => inflateRawSync(bitsOf(bits))).toThrow(/over-subscribed/);
  });

  it('предел размера и точный размер', () => {
    const data = new Uint8Array(100_000);
    const c = u8(deflateRawSync(data));
    expect(() => inflateRawSync(c, { maxSize: 1000 })).toThrow(/the limit/);
    expect(() => inflateRawSync(c, { size: 99_999 })).toThrow(/expected/);
    expect(() => inflateRawSync(c, { size: 100_001 })).toThrow(/shorter/);
    expect(() => inflateRawSync(u8(deflateRawSync(rnd(5000, 1), { level: 0 })), { size: 10 })).toThrow(/expected/);
  });
});
