// Этап 59: цепочка «контейнер → контейнер → файлы» на собранных в тесте образах: .mdf+.mds / .bin+.cue / .img / .iso /
// zip → ISO 9660 → setup.EXE (Wise) → каталог игры; каталог игры на носителе берётся без распаковки инсталлятора;
// музыка из того же образа (importMusic); новый вид контейнера — одной регистрацией; пределы и ошибки.
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/platform/files.ts';
import { importMusic, memoryMusicStore } from '../../src/platform/music-import.ts';
import {
  DEFAULT_UNPACKERS, describeChain, entryAccess, expandSource, gameRootIn, sourceEntriesFromFiles, type SourceEntry, type Unpacker,
} from '../../src/platform/source.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { importUpload, parseGameManifest, type GameManifest, type GameManifestJson } from '../../src/platform/upload.ts';
import { audioTracks, cat, enc, makeCue, makeIso, makeMds, makeWise, peStub, rawData, rnd, type IsoInput } from '../lib/disc-write.ts';
import { makeZip } from '../lib/zip-write.ts';
import { AUDIO, manifest as musicManifest, pcm } from './music-lib.ts';

const GAME: Record<string, Uint8Array> = {
  'data/campaign/init.dat': rnd(3000, 1).map(x => x & 7), 'data/selap.txt': enc('SELAP'), 'data/8/Map.raw': rnd(500, 2),
  'data/extra/a.raw': enc('A'), 'mvos.cfg': enc('cfg'),
};
const REQUIRED = ['data/campaign/init.dat', 'data/selap.txt', 'data/8/Map.raw'];

async function gameManifest(): Promise<GameManifest> {
  const files: GameManifestJson['files'] = [];
  for (const [p, b] of Object.entries(GAME)) files.push([p, await sha256Hex(b), REQUIRED.includes(p) ? 1 : 0]);
  return parseGameManifest(JSON.stringify({ format: 1, source: 'тест', files } satisfies GameManifestJson));
}
const setup = () => makeWise(Object.entries(GAME).map(([p, data]) => ({ target: '%MAINDIR%\\' + p.replace(/\//g, '\\'), data })));
/** Диск как настоящий: инсталлятор, чужие программы (одна — с «setup» в имени и крупнее), Addon/data с частью файлов. */
const discFiles = (): IsoInput[] => [
  { path: 'setup.EXE', data: setup() },
  { path: 'dxsetup/dxsetup.exe', data: cat(peStub(), rnd(200_000, 4)) },
  { path: 'Autorun.exe', data: peStub() },
  { path: 'Addon/data/selap.txt', data: enc('другая версия') },
  { path: 'movie/intro.mpg', data: rnd(3000, 5) },
];
const disc = () => makeIso(discFiles(), { joliet: true, label: 'THEOCRACY' });
const blobOf = (b: Uint8Array) => new Blob([b as Uint8Array<ArrayBuffer>]);
const files = (fs: Record<string, Uint8Array>) => sourceEntriesFromFiles(Object.entries(fs).map(([name, b]) => ({ name, blob: blobOf(b) })));
/** .mdf с дорожкой данных и дорожками 2–4 из music-lib (их знает манифест музыки) + .mds. */
function mdfDisc(ss: 2352 | 2448 = 2352) {
  const iso = disc(), n = iso.length / 2048;
  const audio = [2, 3, 4].map(t => audioTracks([AUDIO[t]], ss).bytes);
  // PCM дорожек — как в music-lib (pcm(t)): подменяем случайный PCM нужным
  for (const [i, t] of [2, 3, 4].entries()) for (let k = 0; k < AUDIO[t]; k++) audio[i].set(pcm(t).subarray(k * 2352, (k + 1) * 2352), k * ss);
  return { mdf: cat(rawData(iso, { sectorSize: ss }), ...audio), mds: makeMds([{ audio: false, sectors: n }, ...[2, 3, 4].map(t => ({ audio: true, sectors: AUDIO[t] }))], ss) };
}

describe('цепочка источников', () => {
  it('.mdf + .mds → ISO → setup.EXE (Wise) → каталог игры; importUpload полный; музыка тем же действием', async () => {
    const m = await gameManifest();
    const { mdf, mds } = mdfDisc(2448);
    const progress: string[] = [];
    const r = await expandSource(files({ 'Образы/DISC.mdf': mdf, 'Образы/DISC.mds': mds, 'Образы/readme.txt': enc('x') }), m,
      { onProgress: p => progress.push(`${p.depth} ${p.message}`) });
    expect(r.found).toBe(true);
    expect(r.root).toBe('');
    expect(r.chain.map(s => s.kind)).toEqual(['mdf+mds', 'iso9660', 'Wise']);
    expect(r.origin).toBe('mdf+mds (DISC.mdf) → iso9660 (DISC (data track).iso) → Wise (setup.EXE)');
    // чужой dxsetup.exe (с «setup» в имени, крупнее) пробовался первым и не подошёл
    expect(r.failures).toEqual([expect.objectContaining({ kind: 'Wise', name: 'dxsetup/dxsetup.exe' })]);
    expect(progress.some(p => /Mode 1, 3 audio tracks/.test(p))).toBe(true);
    expect(r.tracks.map(t => [t.track, t.audio])).toEqual([[1, false], [2, true], [3, true], [4, true]]);
    expect(r.music.map(f => f.name)).toEqual(['Образы/DISC.mdf', 'Образы/DISC.mds']);

    const rep = await importUpload(r.entries, m, memoryStore());
    expect(rep.complete).toBe(true);
    expect(rep.required.ok).toBe(3);
    expect(rep.other.ok).toBe(2);
    expect(rep.errors).toEqual([]);

    const mr = await importMusic(r.music, await musicManifest(), memoryMusicStore());
    expect(mr.ok).toEqual([2, 3, 4]);
  });

  it('.iso → Wise: музыки нет, это не ошибка', async () => {
    const m = await gameManifest();
    const r = await expandSource(files({ 'THEO.ISO': disc() }), m);
    expect(r.found).toBe(true);
    expect(describeChain(r.chain)).toBe('iso9660 (THEO.ISO) → Wise (setup.EXE)');
    expect(r.tracks).toEqual([]);
    expect(r.music).toEqual([]);
    expect((await importUpload(r.entries, m, memoryStore())).complete).toBe(true);
  });

  it('.bin + .cue (MODE2/2352), .img без разметки, .mdf без .mds', async () => {
    const m = await gameManifest();
    const iso = disc(), n = iso.length / 2048;
    const bin = cat(rawData(iso, { mode: 2 }), audioTracks([3, 4]).bytes);
    const r = await expandSource(files({ 'cd/Game.BIN': bin, 'cd/game.cue': enc(makeCue('Game.bin', 'MODE2/2352', n, [3, 4])) }), m);
    expect(r.found).toBe(true);
    expect(r.chain[0]).toEqual({ kind: 'bin+cue', name: 'cd/game.cue' });
    expect(r.tracks.filter(t => t.audio).length).toBe(2);
    expect(r.music.map(f => f.name)).toEqual(['cd/game.cue', 'cd/Game.BIN']);

    const img = await expandSource(files({ 'disc.img': iso }), m);
    expect(img.chain.map(s => s.kind)).toEqual(['img', 'iso9660', 'Wise']);
    const mdf = await expandSource(files({ 'disc.mdf': rawData(iso) }), m);
    expect(mdf.chain.map(s => s.kind)).toEqual(['mdf', 'iso9660', 'Wise']);
    expect(mdf.music.map(f => f.name)).toEqual(['disc.mdf']); // разметку возьмёт importMusic из манифеста музыки
  });

  it('zip с образом внутри (образ читается из памяти — у записи zip нет чтения кусками)', async () => {
    const m = await gameManifest();
    const zip = makeZip([{ path: 'Theocracy/THEO.iso', data: disc() }, { path: 'Theocracy/info.txt', data: enc('i') }]);
    const r = await expandSource(files({ 'theo.zip': zip }), m);
    expect(r.found).toBe(true);
    expect(r.chain.map(s => s.kind)).toEqual(['zip', 'iso9660', 'Wise']);
    expect(r.music).toEqual([]);
  });

  it('каталог игры уже на носителе — берётся он, инсталлятор не распаковывается', async () => {
    const m = await gameManifest();
    const installed = Object.fromEntries(Object.entries(GAME).map(([p, b]) => [`Games/Theocracy/${p.replace('data/8/Map.raw', 'DATA/8/map.raw')}`, b]));
    const progress: string[] = [];
    const r = await expandSource(files({ ...installed, 'Games/setup.exe': setup() }), m, { onProgress: p => progress.push(p.message) });
    expect(r.found).toBe(true);
    expect(r.root).toBe('Games/Theocracy');
    expect(r.chain).toEqual([]);
    expect(r.origin).toBe('files as is');
    expect(progress).toEqual([]);
    const rep = await importUpload(r.entries, m, memoryStore());
    expect(rep.complete).toBe(true);
    expect(rep.caseFixed).toBe(1);
  });

  it('Addon/data (часть файлов, чужая версия) — не каталог игры; нет инсталлятора — не найдено', async () => {
    const m = await gameManifest();
    expect(gameRootIn(['Addon/data/selap.txt', 'x.txt'], m)).toBeNull();
    expect(gameRootIn(['Addon/data/selap.txt', 'Addon/data/campaign/init.dat'], m)).toBe('Addon');
    expect(gameRootIn(['Addon/data/selap.txt', 'Addon/data/campaign/init.dat'], m, 1)).toBeNull();
    expect(gameRootIn(['nothing.txt'], m)).toBeNull();
    const r = await expandSource(files({ 'Addon/data/selap.txt': enc('x'), 'readme.txt': enc('r') }), m);
    expect(r).toMatchObject({ found: false, root: null, chain: [], failures: [] });
    expect(r.entries.map(e => e.path)).toEqual(['Addon/data/selap.txt', 'readme.txt']);
  });

  it('испорченный образ и чужой ISO — не найдено, причины в failures', async () => {
    const m = await gameManifest();
    const { mdf, mds } = mdfDisc();
    const cut = await expandSource(files({ 'DISC.mdf': mdf.subarray(0, 20 * 2352), 'DISC.mds': mds }), m);
    expect(cut.found).toBe(false);
    expect(cut.failures.map(f => f.message).join('\n')).toMatch(/truncated/);

    const foreign = makeIso([{ path: 'photos/cat.jpg', data: rnd(5000, 1) }, { path: 'tool.exe', data: peStub() }]);
    const r = await expandSource(files({ 'other.iso': foreign }), m);
    expect(r.found).toBe(false);
    expect(r.failures).toEqual([expect.objectContaining({ kind: 'Wise', name: 'TOOL.EXE', message: expect.stringMatching(/nothing follows the program/) })]);

    const junk = await expandSource(files({ 'junk.iso': rnd(100_000, 3), 'x.cue': enc('FILE "nope.bin" BINARY\n TRACK 01 MODE1/2352\n INDEX 01 00:00:00\n') }), m);
    expect(junk.failures.map(f => f.message)).toEqual([expect.stringMatching(/image file “nope.bin” is missing/), expect.stringMatching(/not an ISO 9660 image/)]);

    const allAudio = await expandSource(files({ 'a.mdf': audioTracks([3]).bytes, 'a.mds': makeMds([{ audio: true, sectors: 3 }]) }), m);
    expect(allAudio.failures[0].message).toMatch(/no data track/);
    const cueAudio = await expandSource(files({ 'a.bin': audioTracks([3]).bytes, 'a.cue': enc('FILE "a.bin" BINARY\n TRACK 01 AUDIO\n INDEX 01 00:00:00\n') }), m);
    expect(cueAudio.failures[0].message).toMatch(/no data track/);
  });

  it('новый вид контейнера — одной регистрацией (выдуманный «.pak»)', async () => {
    const m = await gameManifest();
    // формат «PAK1»: u32 длина JSON-оглавления, оглавление [[путь, смещение, длина]], данные
    const pak = (fs: Record<string, Uint8Array>) => {
      let off = 0;
      const toc = Object.entries(fs).map(([p, b]) => { const e = [p, off, b.length]; off += b.length; return e; });
      const j = enc(JSON.stringify(toc)), h = new Uint8Array(8);
      h.set(enc('PAK1')); new DataView(h.buffer).setUint32(4, j.length, true);
      return cat(h, j, ...Object.values(fs));
    };
    const pakUnpacker: Unpacker = {
      kind: 'pak', order: 15,
      claim: es => es.filter(e => e.path.endsWith('.pak')).map(e => ({ name: e.path, entries: [e] })),
      async open(c) {
        const src = await entryAccess(c.entries[0]);
        const h = await src.read(0, 8);
        if (new TextDecoder().decode(h.subarray(0, 4)) !== 'PAK1') throw new Error('не PAK');
        const n = new DataView(h.buffer, h.byteOffset).getUint32(4, true);
        const toc = JSON.parse(new TextDecoder().decode(await src.read(8, n))) as [string, number, number][];
        return { entries: toc.map(([path, o, len]): SourceEntry => ({ path, size: len, read: () => src.read(8 + n + o, len) })) };
      },
    };
    const input = files({ 'bad.pak': enc('XXXX'), 'game.pak': pak({ 'cd/THEO.iso': disc(), 'notes.txt': enc('n') }) });
    expect((await expandSource(input, m)).found).toBe(false);
    const r = await expandSource(input, m, { unpackers: [...DEFAULT_UNPACKERS, pakUnpacker] });
    expect(r.found).toBe(true);
    expect(r.chain.map(s => s.kind)).toEqual(['pak', 'iso9660', 'Wise']);
    expect(r.failures).toEqual([expect.objectContaining({ kind: 'pak', name: 'bad.pak', message: 'не PAK' }), expect.objectContaining({ name: 'dxsetup/dxsetup.exe' })]);
  });

  it('пределы: глубина и число раскрытых контейнеров', async () => {
    const m = await gameManifest();
    const input = files({ 'THEO.iso': disc() });
    expect((await expandSource(input, m, { maxDepth: 1 })).found).toBe(false);
    const r = await expandSource(input, m, { maxOpen: 2 }); // iso + dxsetup.exe, на setup.EXE — предел
    expect(r.found).toBe(false);
    expect(r.failures.at(-1)!.message).toMatch(/already opened 2/);
    // zip в zip в zip… — предел глубины не даёт уйти вглубь бесконечно
    let z = makeZip([{ path: 'x.txt', data: enc('x') }]);
    for (let i = 0; i < 10; i++) z = makeZip([{ path: `level${i}.zip`, data: z }]);
    const deep = await expandSource(files({ 'deep.zip': z }), m);
    expect(deep.found).toBe(false);
  });

  it('файлы пользователя: путь из webkitRelativePath, чтение целиком и кусками', async () => {
    const f = new File([enc('hello world')], 'a.txt');
    Object.defineProperty(f, 'webkitRelativePath', { value: 'Игра/data/a.txt' });
    const [e, g] = sourceEntriesFromFiles([f, { name: '\\x\\b.bin', blob: blobOf(enc('b')) }]);
    expect(e.path).toBe('Игра/data/a.txt');
    expect(e.size).toBe(11);
    expect(new TextDecoder().decode(await e.read())).toBe('hello world');
    expect(new TextDecoder().decode(await (await entryAccess(e)).read(6, 5))).toBe('world');
    expect(g.path).toBe('x/b.bin');
    expect(new TextDecoder().decode(await (await entryAccess({ path: 'b', blob: blobOf(enc('blob')), read: async () => enc('') })).read(0, 4))).toBe('blob');
    expect((await entryAccess({ path: 'c', read: async () => enc('mem') })).size).toBe(3);
  });

  it('разметка .mds ищет свой .mdf: по имени, иначе единственный в каталоге', async () => {
    const m = await gameManifest();
    const { mdf, mds } = mdfDisc();
    const r = await expandSource(files({ 'a/disc.mds': mds, 'a/other.MDF': mdf, 'b/x.mdf': rnd(10, 1) }), m);
    expect(r.found).toBe(true);
    expect(r.chain[0]).toEqual({ kind: 'mdf+mds', name: 'a/other.MDF' });
    expect(r.failures.map(f => f.name)).not.toContain('a/other.MDF');
  });
});
