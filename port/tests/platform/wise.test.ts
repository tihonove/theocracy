// Этап 59: инсталлятор Wise на мини-инсталляторах, собранных тестом по тому же формату (PE-заглушка, потоки deflate +
// CRC32, сценарий с записями файлов). Ошибки: не PE, нет архива, не Wise, неверный CRC, битый поток, обрезанный файл.
import { describe, expect, it } from 'vitest';
import { installPath, peOverlay, readWise, scriptRecords, WiseError } from '../../src/platform/wise.ts';
import { bytesSource, type RandomAccess } from '../../src/platform/zip.ts';
import { cat, enc, makeWise, peStub, rnd, type WiseInput } from '../lib/disc-write.ts';

const FILES: WiseInput[] = [
  { target: '%MAINDIR%\\data\\selap.txt', data: enc('SELAP '.repeat(100)) },
  { target: '%MAINDIR%\\data\\campaign\\init.dat', data: rnd(20_000, 1).map(x => x & 15) },
  { target: '%MAINDIR%\\mvos.cfg', data: enc('cfg') },
  { target: '%MAINDIR%\\data\\Empty.raw', data: new Uint8Array(0) },
  { target: '%TEMP%\\%W32INST_PATH_%', data: rnd(500, 2) },
  { target: '%MAINDIR%\\data\\café.txt', data: enc('é') }, // имя в cp1252
];
const read = async (b: Uint8Array) => {
  const w = await readWise(bytesSource(b));
  return Object.fromEntries(await Promise.all(w.files.map(async f => [f.path, Buffer.from(await f.read()).toString('hex')])));
};

describe('Wise', () => {
  it('файлы, пути установки, размеры, CRC32 — всё находится разбором', async () => {
    const exe = makeWise(FILES);
    const w = await readWise(bytesSource(exe));
    expect(w.overlay).toBe(0x400);
    expect(w.first).toBe(170);
    expect(w.files.map(f => f.path)).toEqual(['data/selap.txt', 'data/campaign/init.dat', 'mvos.cfg', 'data/Empty.raw', '_TEMP/%W32INST_PATH_%', 'data/café.txt']);
    expect(w.files[0]).toMatchObject({ target: '%MAINDIR%\\data\\selap.txt', size: 600 });
    expect(await read(exe)).toEqual(Object.fromEntries(FILES.map(f => [installPath(f.target), Buffer.from(f.data).toString('hex')])));
  });

  it('другой заголовок, другое число служебных потоков, сжатие stored — без зашитых смещений', async () => {
    for (const o of [{ header: 0, extraStreams: 0 }, { header: 3000, extraStreams: 7 }, { level: 0 }]) {
      const w = await readWise(bytesSource(makeWise(FILES, o)));
      expect(w.files.length).toBe(FILES.length);
      expect(Buffer.from(await w.files[1].read()).equals(Buffer.from(FILES[1].data))).toBe(true);
    }
  });

  it('большой первый поток и сценарий: окно чтения растёт', async () => {
    const many: WiseInput[] = Array.from({ length: 3000 }, (_, i) => ({ target: `%MAINDIR%\\data\\f${i}.raw`, data: enc(`файл ${i}`) }));
    const w = await readWise(bytesSource(makeWise(many)));
    expect(w.script.size).toBeGreaterThan(1 << 17);
    expect(w.files.length).toBe(3000);
    expect(new TextDecoder().decode(await w.files[2999].read())).toBe('файл 2999');
  });

  it('повтор пути: тот же CRC — один файл, другой — «.dup<crc>»', async () => {
    const w = await readWise(bytesSource(makeWise([
      ...FILES.slice(0, 2), { target: '%MAINDIR%\\data\\selap.txt', data: FILES[0].data }, { target: '%MAINDIR%\\data\\selap.txt', data: enc('другой') },
    ])));
    expect(w.files.map(f => f.path)).toEqual(['data/selap.txt', 'data/campaign/init.dat', `data/selap.txt.dup${w.files[2].crc32.toString(16).padStart(8, '0')}`]);
  });

  it('неверный CRC32 и битый поток — ошибка только этого файла', async () => {
    const w = await readWise(bytesSource(makeWise(FILES.map((f, i) => (i === 2 ? { ...f, badCrc: true } : f)), { corrupt: 1 })));
    await expect(w.files[0].read()).resolves.toBeInstanceOf(Uint8Array);
    await expect(w.files[1].read()).rejects.toThrow(WiseError);
    await expect(w.files[2].read()).rejects.toThrow(/CRC32 mismatch/);
    await expect(w.files[3].read()).resolves.toHaveLength(0);
  });

  it('обрезанный инсталлятор: файлы за концом — ошибка по файлу', async () => {
    const exe = makeWise([...FILES, { target: '%MAINDIR%\\data\\last.bin', data: rnd(50_000, 9) }]);
    // как будто источник короче (данные последнего файла не дочитать), хотя заявлен полным
    const short: RandomAccess = { size: exe.length, read: async (o, n) => exe.subarray(o, Math.min(o + n, exe.length - 100)) };
    const w = await readWise(short);
    await expect(w.files.at(-1)!.read()).rejects.toThrow(/truncated/);
    // а настоящий обрезанный файл: запись последнего файла выпадает (данные за концом архива)
    const cut = await readWise(bytesSource(exe.subarray(0, exe.length - 100)));
    expect(cut.files.length).toBe(FILES.length);
  });

  it('не Wise: не программа, нет PE, нет архива, нет потоков, нет записей, нет базы — WiseError', async () => {
    await expect(readWise(bytesSource(enc('просто текст, не программа')))).rejects.toThrow(/no “MZ”/);
    const mz = peStub().slice(); mz[0x80] = 0;
    await expect(readWise(bytesSource(mz))).rejects.toThrow(/no PE header/);
    const sec = peStub().slice(); new DataView(sec.buffer).setUint16(0x86, 200, true);
    await expect(readWise(bytesSource(sec))).rejects.toThrow(/section table/);
    await expect(readWise(bytesSource(peStub()))).rejects.toThrow(/nothing follows the program/);
    await expect(readWise(bytesSource(cat(peStub(), rnd(20_000, 5))))).rejects.toThrow(/no deflate stream/);
    expect(await peOverlay(bytesSource(peStub()))).toBe(0x400);
    // сценарий без записей файлов
    await expect(readWise(bytesSource(makeWise([])))).rejects.toThrow(/no file records/);
    // запись есть, а потока первого файла нет (служебные потоки кончились мусором)
    const exe = makeWise(FILES, { corrupt: 0 });
    await expect(readWise(bytesSource(exe))).rejects.toThrow(/start of the file data/);
  });

  it('разбор сценария: записи по виду, мусор отсеивается', () => {
    const h = Buffer.alloc(43); h.writeUInt32LE(10, 3); h.writeUInt32LE(30, 7); h.writeUInt32LE(5, 15); h.writeUInt32LE(0xabc, 39);
    const bad = Buffer.alloc(43); bad[0] = 1;
    const s = cat(enc('xx'), h, enc('%MAINDIR%\\a\\b.txt\0'), bad, enc('%MAINDIR%\\c.txt\0'), enc('%X%\\'), h, enc('%INST%\\a\x7fb\0'));
    expect(scriptRecords(s)).toEqual([{ target: '%MAINDIR%\\a\\b.txt', start: 10, end: 30, size: 5, crc: 0xabc }]);
    expect(installPath('%MAINDIR%\\data\\x.raw')).toBe('data/x.raw');
    expect(installPath('%SYS32%\\x.dll')).toBe('_SYS32/x.dll');
  });
});
