// Этап 44 (правка ядра, «Входящие» этапа 5): запись сохранения растёт за 1 МиБ — скаляр, попавший на границу роста буфера,
// пишется в новый буфер (раньше `this.dv.setX(this.room(n), …)` брал старый DataView — RangeError на сохранении партии
// ai=own с тысячами людей).
import { describe, expect, it } from 'vitest';
import { WriteIo } from '../src/core/save/io.ts';

const MIB = 1 << 20; // число: начальный размер буфера записи (io.ts)

describe('WriteIo: рост буфера', () => {
  for (const [name, n, put] of [
    ['u8', 1, (io: WriteIo) => io.u8(0xab)], ['u16', 2, (io: WriteIo) => io.u16(0xabcd)], // число: значения
    ['u32', 4, (io: WriteIo) => io.u32(0xabcdef01)], ['i32', 4, (io: WriteIo) => io.i32(-2)], // число: значения
  ] as const) {
    it(`${name} на границе 1 МиБ — в новом буфере`, () => {
      const io = new WriteIo();
      io.bytes(MIB - 1, new Array<number>(MIB - 1).fill(7)); // число: заполнитель
      put(io);
      const out = io.result();
      expect(out.length).toBe(MIB - 1 + n);
      const dv = new DataView(out.buffer, MIB - 1);
      const got = n === 1 ? dv.getUint8(0) : n === 2 ? dv.getUint16(0, true) : name === 'i32' ? dv.getInt32(0, true) : dv.getUint32(0, true);
      expect(got).toBe(name === 'u8' ? 0xab : name === 'u16' ? 0xabcd : name === 'i32' ? -2 : 0xabcdef01); // число: значения
      expect(out[MIB - 2]).toBe(7); // число: заполнитель цел
    });
  }
});
