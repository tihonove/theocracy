// Этап 59: дорожка данных образа (сырые секторы 2352/2448, Mode 1/2, .mds/.cue, без разметки) и ISO 9660 (+ Joliet)
// на мини-образах, собранных в тесте. Ошибки: обрезанный образ, не ISO, битые каталоги.
import { describe, expect, it } from 'vitest';
import { concatSource, dataTrackFrom, detectDataTrack, LOGICAL, logicalSource, sliceSource } from '../../src/platform/cd-sectors.ts';
import { IsoError, isIso, readIso } from '../../src/platform/iso9660.ts';
import { cueLayout, ImageError, parseCue, parseMds } from '../../src/platform/music-image.ts';
import { bytesSource, type RandomAccess } from '../../src/platform/zip.ts';
import { audioTracks, cat, enc, makeCue, makeIso, makeMds, rawData, rnd } from '../lib/disc-write.ts';

const FILES = [
  { path: 'readme.txt', data: enc('привет') },
  { path: 'Data/Big.bin', data: rnd(10_000, 1) },
  { path: 'Data/sub/deep/x.raw', data: rnd(3000, 2) },
  { path: 'Data/empty.dat', data: new Uint8Array(0) },
  { path: 'setup.EXE', data: rnd(5000, 3) },
];
/** Источник со счётчиком чтений (проверка «кусками, не целиком»). */
const counted = (b: Uint8Array) => {
  const s = { reads: 0, bytes: 0, max: 0 };
  const src: RandomAccess = { size: b.length, read: async (o, n) => { s.reads++; const r = b.subarray(o, Math.min(o + n, b.length)); s.bytes += r.length; s.max = Math.max(s.max, r.length); return r; } };
  return { src, s };
};
const contents = async (src: RandomAccess) => {
  const v = await readIso(src);
  return Object.fromEntries(await Promise.all(v.files.map(async f => [f.path, Buffer.from(await f.read()).toString('hex')])));
};
const expected = (joliet: boolean) => Object.fromEntries(FILES.map(f => [joliet ? f.path : f.path.toUpperCase(), Buffer.from(f.data).toString('hex')]));

describe('ISO 9660', () => {
  it('первичный описатель: имена без версии «;1», каталоги, пустой файл', async () => {
    const iso = makeIso(FILES);
    expect(await isIso(bytesSource(iso))).toBe(true);
    const v = await readIso(bytesSource(iso));
    expect(v.joliet).toBe(false);
    expect(v.label).toBe('TEST_DISC');
    expect(v.truncated).toBe(false);
    expect(v.blocks * LOGICAL).toBe(iso.length);
    expect(await contents(bytesSource(iso))).toEqual(expected(false));
  });

  it('Joliet: берутся его имена (регистр как есть)', async () => {
    const v = await readIso(bytesSource(makeIso(FILES, { joliet: true, label: 'Диск' })));
    expect(v.joliet).toBe(true);
    expect(v.label).toBe('Диск');
    expect(await contents(bytesSource(makeIso(FILES, { joliet: true })))).toEqual(expected(true));
  });

  it('каталог на несколько секторов и многоэкстентный файл', async () => {
    const big = rnd(9000, 4);
    const iso = makeIso([...FILES, { path: 'Data/multi.bin', data: big, split: 4096 }], { joliet: true, padRoot: 80 });
    const v = await readIso(bytesSource(iso));
    expect(v.files.filter(f => f.path.startsWith('PAD')).length).toBe(80);
    const m = v.files.find(f => f.path === 'Data/multi.bin')!;
    expect(m.size).toBe(9000);
    expect(Buffer.from(await m.read()).equals(Buffer.from(big))).toBe(true);
    expect(Buffer.from(await m.access().read(4000, 200)).equals(Buffer.from(big.subarray(4000, 4200)))).toBe(true);
  });

  it('файл кусками: окно образа, чтение за концом файла — короче', async () => {
    const iso = makeIso(FILES);
    const { src, s } = counted(iso);
    const v = await readIso(src);
    const f = v.files.find(x => x.path === 'DATA/BIG.BIN')!;
    const a = f.access();
    expect(a.size).toBe(10_000);
    s.max = 0;
    expect(Buffer.from(await a.read(9990, 100)).equals(Buffer.from(FILES[1].data.subarray(9990)))).toBe(true);
    expect((await a.read(20_000, 5)).length).toBe(0);
    expect(s.max).toBe(10);
  });

  it('не ISO, короткий файл, обрезанный образ — IsoError с понятной причиной', async () => {
    await expect(readIso(bytesSource(rnd(40 * LOGICAL, 1)))).rejects.toThrow(/no volume descriptor in sector 16/);
    await expect(readIso(bytesSource(rnd(1000, 1)))).rejects.toThrow(/shorter than 17 sectors/);
    expect(await isIso(bytesSource(rnd(100, 1)))).toBe(false);
    const iso = makeIso(FILES);
    const v = await readIso(bytesSource(iso.subarray(0, iso.length - 2 * LOGICAL)));
    expect(v.truncated).toBe(true);
    const last = v.files.reduce((a, f) => (f.lba > a.lba ? f : a));
    await expect(last.read()).rejects.toThrow(IsoError);
    expect(() => last.access()).toThrow(/image is truncated/);
    // каталоги за концом
    await expect(readIso(bytesSource(iso.subarray(0, 20 * LOGICAL)))).rejects.toThrow(/past the end of the image/);
  });

  it('битые каталоги и описатели: без зависаний', async () => {
    const iso = makeIso(FILES);
    const pvd = 16 * LOGICAL, dv = new DataView(iso.buffer);
    const rootLba = dv.getUint32(pvd + 156 + 2, true);
    // запись каталога короче 34 байт
    const a = iso.slice(); a[rootLba * LOGICAL + 68] = 10;
    await expect(readIso(bytesSource(a))).rejects.toThrow(/damaged record in directory/);
    // имя за концом записи
    const b = iso.slice(); b[rootLba * LOGICAL + 68 + 32] = 200;
    await expect(readIso(bytesSource(b))).rejects.toThrow(/name runs past|damaged record/);
    // длина блока не 2048
    const c = iso.slice(); new DataView(c.buffer).setUint16(pvd + 128, 512, true);
    await expect(readIso(bytesSource(c))).rejects.toThrow(/block length 512/);
    // только описатель-терминатор, без первичного
    const d = iso.slice(); d[pvd] = 255;
    await expect(readIso(bytesSource(d))).rejects.toThrow(/without a primary/);
    // петля: подкаталог указывает на корень — второй раз не обходится
    const e = iso.slice();
    const v0 = await readIso(bytesSource(iso));
    expect(v0.files.length).toBe(5);
    const root = e.subarray(rootLba * LOGICAL, rootLba * LOGICAL + LOGICAL);
    // запись «Data» — третья в корне (после «.» и «..»): ставим её экстент на корень
    const third = 34 + 34;
    new DataView(root.buffer, root.byteOffset).setUint32(third + 2, rootLba, true);
    const loop = await readIso(bytesSource(e));
    expect(loop.files.map(f => f.path).sort()).toEqual(['README.TXT', 'SETUP.EXE']);
    // огромный каталог, предел числа записей, предел глубины
    const f = iso.slice(); new DataView(f.buffer).setUint32(pvd + 156 + 10, 1 << 30, true);
    await expect(readIso(bytesSource(f))).rejects.toThrow(/larger than|exceed|more than/);
    await expect(readIso(bytesSource(iso), { maxEntries: 3 })).rejects.toThrow(/records/);
    await expect(readIso(bytesSource(iso), { maxDepth: 1 })).rejects.toThrow(/deeper/);
  });

  it('недопустимое имя и незаконченный многоэкстентный файл', async () => {
    const iso = makeIso([{ path: 'a.bin', data: rnd(5000, 1), split: 2048 }, { path: 'b.txt', data: enc('b') }], { joliet: false });
    const v = await readIso(bytesSource(iso));
    expect(v.files.map(f => f.path)).toEqual(['A.BIN', 'B.TXT']);
    const rootLba = new DataView(iso.buffer).getUint32(16 * LOGICAL + 156 + 2, true);
    // убрать флаг 0x80 у второго экстента не трогаем; ставим 0x80 последней записи (B.TXT) — файл не закончен
    const x = iso.slice(), d = x.subarray(rootLba * LOGICAL);
    let p = 0, lastP = 0;
    while (d[p]) { lastP = p; p += d[p]; }
    d[lastP + 25] = 0x80;
    await expect(readIso(bytesSource(x))).rejects.toThrow(/multi-extent/);
    const y = iso.slice(), dy = y.subarray(rootLba * LOGICAL);
    dy[34 + 34 + 33] = '/'.charCodeAt(0);
    await expect(readIso(bytesSource(y))).rejects.toThrow(/invalid name/);
    // у последнего экстента A.BIN флаг «не последний» — за ним идёт другой файл
    const z = iso.slice(), dz = z.subarray(rootLba * LOGICAL);
    let q = 34 + 34; // первый экстент A.BIN (после «.» и «..»)
    q += dz[q]; q += dz[q]; // третий
    dz[q + 25] = 0x80;
    await expect(readIso(bytesSource(z))).rejects.toThrow(/multi-extent/);
  });
});

describe('дорожка данных образа', () => {
  const iso = makeIso(FILES, { joliet: true });
  const n = iso.length / LOGICAL;

  for (const ss of [2352, 2448] as const) for (const mode of [1, 2] as const)
    it(`сырые секторы ${ss}, Mode ${mode}: без разметки — по синхрогруппе`, async () => {
      const raw = cat(rawData(iso, { sectorSize: ss, mode }), audioTracks([3, 4], ss).bytes);
      const { src, s } = counted(raw);
      const dt = await detectDataTrack(src, 'x');
      expect(dt).toMatchObject({ sectorSize: ss, dataOffset: mode === 1 ? 16 : 24, mode, offset: 0 });
      expect(await contents(logicalSource(src, dt, 4))).toEqual(expected(true));
      expect(s.max).toBeLessThanOrEqual(4 * ss + 2448 + 16); // пачками, не целиком
    });

  it('.mdf + .mds: дорожка данных по разметке, звуковые дорожки — в разметке', async () => {
    const audio = audioTracks([3, 5], 2448);
    const mdf = cat(rawData(iso, { sectorSize: 2448 }), audio.bytes);
    const tracks = parseMds(makeMds([{ audio: false, sectors: n }, { audio: true, sectors: 3 }, { audio: true, sectors: 5 }], 2448), 'disc.mdf', mdf.length);
    expect(tracks.map(t => [t.track, t.audio, t.sectors])).toEqual([[1, false, n], [2, true, 3], [3, true, 5]]);
    const dt = await dataTrackFrom(bytesSource(mdf), tracks[0], 'disc.mds');
    expect(dt).toMatchObject({ sectors: n, sectorSize: 2448, dataOffset: 16 });
    expect(await contents(logicalSource(bytesSource(mdf), dt))).toEqual(expected(true));
    await expect(dataTrackFrom(bytesSource(mdf), tracks[1], 'disc.mds')).rejects.toThrow(/is audio/);
  });

  it('.bin + .cue: MODE1/2352, MODE2/2352, MODE1/2048, MODE2/2336', async () => {
    for (const [type, bin] of [
      ['MODE1/2352', rawData(iso)], ['MODE2/2352', rawData(iso, { mode: 2 })], ['MODE1/2048', iso],
    ] as const) {
      const all = cat(bin, audioTracks([2]).bytes);
      const lay = cueLayout(parseCue(makeCue('disc.bin', type, n, [2])), new Map([['disc.bin', all.length]]));
      const dt = await dataTrackFrom(bytesSource(all), lay[0], 'disc.cue');
      expect(await contents(logicalSource(bytesSource(all), dt))).toEqual(expected(true));
    }
    // MODE2/2336: подзаголовок 8 байт + данные
    const m2 = new Uint8Array(n * 2336);
    for (let i = 0; i < n; i++) m2.set(iso.subarray(i * LOGICAL, (i + 1) * LOGICAL), i * 2336 + 8);
    const lay = cueLayout(parseCue(makeCue('d.bin', 'MODE2/2336', n, [])), new Map([['d.bin', m2.length]]));
    expect(await contents(logicalSource(bytesSource(m2), await dataTrackFrom(bytesSource(m2), lay[0], 'd.cue')))).toEqual(expected(true));
  });

  it('ISO без синхрогруппы — секторы 2048; слишком короткий — ошибка', async () => {
    const dt = await detectDataTrack(bytesSource(iso), 'disc.img');
    expect(dt).toMatchObject({ sectorSize: 2048, dataOffset: 0, sectors: n });
    expect(await contents(logicalSource(bytesSource(iso), dt))).toEqual(expected(true));
    await expect(detectDataTrack(bytesSource(rnd(1000, 1)), 'x.img')).rejects.toThrow(/too short/);
  });

  it('не дорожка данных: режим 0, Mode 2 Form 2, неизвестная длина сектора, обрезанный образ', async () => {
    const raw = rawData(iso);
    const m0 = raw.slice(); m0[15] = 0;
    await expect(detectDataTrack(bytesSource(m0), 'x')).rejects.toThrow(/sector mode 0/);
    const f2 = rawData(iso, { mode: 2 }); f2[18] = 0x20;
    await expect(detectDataTrack(bytesSource(f2), 'x')).rejects.toThrow(/Form 2/);
    const t = { track: 1, audio: false, file: 'x', offset: 0, sectors: n, sectorSize: 2340 };
    await expect(dataTrackFrom(bytesSource(raw), t, 'x')).rejects.toThrow(/sector length 2340/);
    await expect(dataTrackFrom(bytesSource(raw), { ...t, sectorSize: 2352, offset: raw.length }, 'x')).rejects.toThrow(/truncated/);
    await expect(dataTrackFrom(bytesSource(rnd(5000, 1)), { ...t, sectorSize: 2352 }, 'x')).rejects.toThrow(/sync pattern/);
    // сектор 2448 определяется по синхрогруппе второго сектора; один сектор — по делимости размера
    const one = rawData(iso.subarray(0, LOGICAL), { sectorSize: 2448 });
    expect((await detectDataTrack(bytesSource(one), 'x')).sectorSize).toBe(2448);
    // обрезан посреди дорожки: чтение за концом — ImageError
    const cut = raw.subarray(0, raw.length - 3000);
    const dt = await detectDataTrack(bytesSource(cut), 'x');
    const src = logicalSource(bytesSource(cut), { ...dt, sectors: n });
    await expect(src.read((n - 1) * LOGICAL, LOGICAL)).rejects.toThrow(ImageError);
    expect((await src.read(n * LOGICAL, 10)).length).toBe(0);
  });

  it('кэш пачки: соседние мелкие чтения — одно чтение образа', async () => {
    const { src, s } = counted(rawData(iso));
    const l = logicalSource(src, { offset: 0, sectors: n, sectorSize: 2352, dataOffset: 16, mode: 1 }, 64);
    for (let i = 0; i < Math.min(n, 30); i++) await l.read(i * LOGICAL + 5, 100);
    expect(s.reads).toBe(1);
  });

  it('окно и склейка источников', async () => {
    const b = rnd(100, 1);
    const w = sliceSource(bytesSource(b), 10, 20);
    expect([...await w.read(15, 10)]).toEqual([...b.subarray(25, 30)]);
    expect((await w.read(25, 1)).length).toBe(0);
    const c = concatSource([sliceSource(bytesSource(b), 0, 10), sliceSource(bytesSource(b), 50, 10)]);
    expect(c.size).toBe(20);
    expect([...await c.read(5, 10)]).toEqual([...b.subarray(5, 10), ...b.subarray(50, 55)]);
    expect((await c.read(20, 1)).length).toBe(0);
    const broken = concatSource([sliceSource(bytesSource(b), 95, 10)]);
    await expect(broken.read(0, 10)).rejects.toThrow(/truncated/);
  });
});
