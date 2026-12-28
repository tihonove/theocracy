// Музыка «принеси свои» (этап 22): узнавание дорожек (содержимое, имя, TOC образа), сверка с манифестом (sha256 PCM,
// MD5 FLAC, длительность Ogg), отчёт, хранилище, источник из хранилища, openMusic в режимах server/user.
// Настоящие данные (raw/audio, образ .mdf/.mds, work/22-music) — пропуск, если их нет; образ читается Blob.slice (openAsBlob).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { filesAsMusic, importMusic, isMusicFile, memoryMusicStore, musicReport, storedMusic } from '../../src/platform/music-import.ts';
import { openMusic, userMusic } from '../../src/platform/music-open.ts';
import { MusicTrackMissing, parseMusicManifest } from '../../src/platform/music.ts';
import { wavHeader } from '../../src/platform/music-formats.ts';
import { AUDIO, file, flac, has, hex, image, manifest, manifestJson, mds, opus, pcm, REAL, realFile, SECTOR, vorbis, wav } from './music-lib.ts';

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const cue = (bin: string) => `FILE "${bin}" BINARY\nTRACK 01 MODE1/2352\nINDEX 01 00:00:00\nTRACK 02 AUDIO\nINDEX 00 00:00:02\nINDEX 01 00:00:04\nTRACK 03 AUDIO\nINDEX 01 00:00:07\nTRACK 04 AUDIO\nINDEX 01 00:00:12\n`;
const MANIFEST_PATH = join(import.meta.dirname, '../../../stages/22-music/out/music-manifest.json');

describe('отдельные файлы дорожек', () => {
  it('WAV: точная сверка sha256 PCM; дорожка — по длине, даже если имя врёт; отчёт: каких нет', async () => {
    const m = await manifest(), store = memoryMusicStore();
    const r = await importMusic([wav(2), wav(3, 'music/track07.wav'), file('readme.txt', new Uint8Array(3))], m, store);
    expect(r.accepted.map(a => [a.track, a.status, a.method])).toEqual([[2, 'ok', 'sha256'], [3, 'ok', 'sha256']]);
    expect(r.ok).toEqual([2, 3]);
    expect(r.missing).toEqual([4]);
    expect(r.ignored).toEqual(['readme.txt']);
    expect(r.complete).toBe(false);
    expect(await bytes((await store.get(3))!)).toEqual(await bytes(wav(3).blob));
  });
  it('WAV: битый PCM той же длины — bad (sha256); не CD-DA — по имени, bad; длина чужая и имени нет — отвергнут', async () => {
    const m = await manifest(), store = memoryMusicStore();
    const bad = pcm(4); bad[100] ^= 1;
    const r = await importMusic([
      file('x.wav', wavHeader(bad.length), bad),
      file('track03.wav', wavHeader(400, 22050, 1, 16), new Uint8Array(400)),
      file('unknown.wav', wavHeader(400), new Uint8Array(400)),
      file('track02.wav', new TextEncoder().encode('not a wav at all')),
    ], m, store);
    expect(r.accepted.map(a => [a.track, a.status, a.why])).toEqual([[4, 'bad', 'PCM sha256 mismatch'], [3, 'bad', 'not CD-DA: 22050 Hz, 16 bits, 1 channels'], [2, 'bad', 'could not parse the WAV header']]);
    expect(r.rejected.map(x => x.name)).toEqual(['unknown.wav']);
    expect(r.mismatched).toEqual([2, 3, 4]);
    // короче, чем нужно, но с номером в имени — bad по длине
    const short = await importMusic([file('track04.wav', wavHeader(SECTOR), pcm(4).subarray(0, SECTOR))], m, memoryMusicStore());
    expect(short.accepted[0]).toMatchObject({ track: 4, status: 'bad', why: `length 588 samples, expected ${AUDIO[4] * 588}` });
  });
  it('FLAC: MD5 из STREAMINFO и длина — ok; другой MD5 — bad; MD5 нулями — approx; не CD-DA / не FLAC — bad', async () => {
    const m = await manifest();
    const r = await importMusic([
      flac(2), flac(3, 'track03.flac', 'ff'.repeat(16)), flac(4, 'b.flac', '0'.repeat(32)),
      file('track02 hi-res.flac', (await import('./music-lib.ts')).flacHead({ samples: 10, md5: '0'.repeat(32), rate: 96000 })),
      file('03.flac', new TextEncoder().encode('garbage')),
    ], m, memoryMusicStore());
    expect(r.accepted.map(a => [a.track, a.status, a.method])).toEqual([
      [2, 'ok', 'md5'], [3, 'bad', 'md5'], [4, 'approx', 'duration'], [2, 'bad', 'none'], [3, 'bad', 'none']]);
    expect(r.accepted[3].kept).toBe(true); // ok уже есть — хуже не заменяет
    expect(r.ok).toEqual([2]);
    expect(r.approx).toEqual([4]);
    // FLAC с длиной другой дорожки, но номером в имени, которого нет в длинах: узнан по длине
    const len = await importMusic([file('track09.flac', (await import('./music-lib.ts')).flacHead({ samples: AUDIO[3] * 588, md5: hex('md5', pcm(3)) }))], m, memoryMusicStore());
    expect(len.accepted.map(a => [a.track, a.status])).toEqual([[3, 'ok']]);
    const wrongLen = await importMusic([file('track02.flac', (await import('./music-lib.ts')).flacHead({ samples: 5, md5: hex('md5', pcm(2)) }))], m, memoryMusicStore());
    expect(wrongLen.accepted[0]).toMatchObject({ track: 2, status: 'bad', method: 'md5' });
  });
  it('Ogg Opus/Vorbis: длительность ± 0,25 с — approx «не сверено побитно»; дальше — по имени, bad', async () => {
    // длины дорожек — 10, 20, 30 с (синтетические PCM слишком коротки для допуска 0,25 с)
    const j = manifestJson();
    j.tracks.forEach((t, i) => { t.samples = 441000 * (i + 1); });
    const m = await parseMusicManifest(JSON.stringify(j));
    const r = await importMusic([
      file('a.opus', opus(10.1)), file('b.ogg', vorbis(19.8)), file('track04.ogg', opus(31)), file('track02.oga', new TextEncoder().encode('x'.repeat(40))),
    ], m, memoryMusicStore());
    expect(r.accepted.map(a => [a.track, a.status, a.method])).toEqual([[2, 'approx', 'duration'], [3, 'approx', 'duration'], [4, 'bad', 'duration'], [2, 'bad', 'none']]);
    expect(r.accepted[0].why).toMatch(/not compared bit by bit/);
    expect(r.approx).toEqual([2, 3]);
  });
});

describe('образ диска', () => {
  const img = image();
  const mdf = (name = 'disc.mdf') => file(name, img.bytes);
  it('.mdf + .mds: дорожки по TOC, точная сверка; дорожка данных и вне манифеста — мимо; хранится WAV', async () => {
    const m = await manifest(), store = memoryMusicStore();
    const r = await importMusic([file('Disc.MDS', mds()), mdf('disc.mdf')], m, store);
    expect(r.accepted.map(a => [a.track, a.status])).toEqual([[2, 'ok'], [3, 'ok'], [4, 'ok']]);
    expect(r.complete).toBe(true);
    expect(r.accepted[0].from).toBe('disc.mdf (disc.mds, track 2)');
    const w = await bytes((await store.get(3))!);
    expect(w.subarray(44)).toEqual(pcm(3));
    expect(w.subarray(0, 44)).toEqual(wavHeader(AUDIO[3] * SECTOR));
  });
  it('.mdf без .mds — по таблице манифеста, если размер как у известного диска; иначе — отвергнут; .mds без .mdf — отвергнут', async () => {
    const m = await manifest();
    expect((await importMusic([mdf('copy.MDF')], m, memoryMusicStore())).ok).toEqual([2, 3, 4]);
    const r = await importMusic([file('other.mdf', img.bytes.subarray(1)), file('a/disc.mds', mds())], m, memoryMusicStore());
    expect(r.errors).toEqual([]); // единственный .mdf берётся к .mds и с другим именем
    expect((await importMusic([file('other.mdf', img.bytes.subarray(1))], m, memoryMusicStore())).rejected.map(x => x.name)).toEqual(['other.mdf']);
    expect((await importMusic([file('lonely.mds', mds())], m, memoryMusicStore())).rejected.map(x => x.name)).toEqual(['lonely.mds']);
    const noImage = await manifest({ image: undefined });
    expect((await importMusic([mdf()], noImage, memoryMusicStore())).rejected.length).toBe(1);
  });
  it('.bin + .cue (INDEX 00 = pregap не входит в дорожку); имя файла в cue другое — единственный .bin; нет .bin — ошибка', async () => {
    const m = await manifest();
    // в .bin перед дорожкой 2 два сектора pregap (INDEX 00), как у cdrdao
    const { cat } = await import('./music-lib.ts');
    const bin = cat(img.bytes.subarray(0, 2 * SECTOR), new Uint8Array(2 * SECTOR), img.bytes.subarray(4 * SECTOR));
    const ok = await importMusic([file('rip/Theocracy.cue', new TextEncoder().encode(cue('Theocracy.bin'))), file('rip/theocracy.BIN', bin)], m, memoryMusicStore());
    expect(ok.accepted.map(a => [a.track, a.status])).toEqual([[2, 'ok'], [3, 'ok'], [4, 'ok']]);
    const other = await importMusic([file('a.cue', new TextEncoder().encode(cue('renamed.bin'))), file('b.bin', bin)], m, memoryMusicStore());
    expect(other.ok).toEqual([2, 3, 4]);
    const none = await importMusic([file('a.cue', new TextEncoder().encode(cue('x.bin')))], m, memoryMusicStore());
    expect(none.errors[0]).toMatch(/image file “x.bin” is missing/);
    const broken = await importMusic([file('a.cue', new TextEncoder().encode('garbage'))], m, memoryMusicStore());
    expect(broken.errors[0]).toMatch(/no tracks/);
  });
  it.skipIf(!has(REAL.mdf) || !has(REAL.mds))('настоящий образ THEOCRACY_DISC2.mdf (+.mds и без .mds): все 7 дорожек = sha256 манифеста (= raw/audio)', async () => {
    const m = await parseMusicManifest(readFileSync(MANIFEST_PATH, 'utf8'));
    const mdfFile = await realFile(REAL.mdf);
    const a = await importMusic([await realFile(REAL.mds), mdfFile], m, memoryMusicStore());
    expect(a.accepted.map(x => `${x.track}:${x.status}`)).toEqual([2, 3, 4, 5, 6, 7, 8].map(t => `${t}:ok`));
    expect(a.complete).toBe(true);
    const b = await importMusic([mdfFile], m, memoryMusicStore());
    expect(b.ok).toEqual([2, 3, 4, 5, 6, 7, 8]);
  }, 120_000);
  it.skipIf(!has(REAL.audio) || !has(REAL.music))('настоящие WAV raw/audio — ok (sha256); сжатые Opus work/22-music — approx по длительности', async () => {
    const m = await parseMusicManifest(readFileSync(MANIFEST_PATH, 'utf8'));
    const wavs = await Promise.all(m.json.tracks.map(t => realFile(join(REAL.audio, `track0${t.track}.wav`))));
    expect((await importMusic(wavs, m, memoryMusicStore())).ok).toEqual([2, 3, 4, 5, 6, 7, 8]);
    const ops = await Promise.all(m.json.tracks.map(t => realFile(join(REAL.music, t.file), `x${t.track}.opus`)));
    const r = await importMusic(ops, m, memoryMusicStore());
    expect(r.approx).toEqual([2, 3, 4, 5, 6, 7, 8]); // узнаны по длительности, имена без номеров дорожек
    expect(r.complete).toBe(true);
  }, 120_000);
});

describe('хранилище и источник', () => {
  it('загрузки копятся; не хуже — заменяет; другой манифест — хранилище очищается; прогресс', async () => {
    const m = await manifest(), store = memoryMusicStore();
    await importMusic([file('track02.opus', opus(1))], m, store); // узнан по имени, длина не та — bad; потом ok заменяет
    const p: string[] = [];
    const r = await importMusic([wav(2), wav(4)], m, store, x => p.push(`${x.done}/${x.total}`));
    expect(p).toEqual(['0/2', '1/2', '2/2']);
    expect(r.ok).toEqual([2, 4]);
    expect((await store.getMeta())!.tracks[2].type).toBe('audio/wav');
    const m2 = await manifest({ source: 'другой' });
    expect(musicReport(m2, await store.getMeta()).missing).toEqual([2, 3, 4]);
    await importMusic([wav(3)], m2, store);
    expect(Object.keys((await store.getMeta())!.tracks)).toEqual(['3']);
    expect(await store.get(2)).toBeUndefined();
  });
  it('storedMusic: список, has, read, open (blob:-адрес и тип); нет дорожки — MusicTrackMissing', async () => {
    const m = await manifest(), store = memoryMusicStore();
    await importMusic([wav(2), flac(3)], m, store);
    const s = storedMusic(store, (await store.getMeta())!);
    expect(s.tracks()).toEqual([2, 3]);
    expect(s.has(3) && !s.has(4)).toBe(true);
    expect((await s.read(2)).size).toBe(44 + AUDIO[2] * SECTOR);
    const ref = await s.open(3);
    expect(ref.url).toMatch(/^blob:/);
    expect(ref.type).toBe('audio/flac');
    ref.release();
    await expect(s.read(4)).rejects.toBeInstanceOf(MusicTrackMissing);
    expect(s.origin).toMatch(/^your music/);
  });
  it('исключение при сохранении → errors, остальное принято', async () => {
    const m = await manifest(), store = memoryMusicStore();
    const put = store.put;
    store.put = async (t, b) => { if (t === 3) throw new Error('диск полон'); return put(t, b); };
    const r = await importMusic([wav(2), wav(3)], m, store);
    expect(r.errors).toEqual(['track03.wav: диск полон']);
    expect(r.ok).toEqual([2]);
  });
  it('фильтр файлов; File → MusicFile (webkitRelativePath)', () => {
    expect(['a.WAV', 'b.flac', 'c.opus', 'd.mdf', 'e.mds', 'f.cue', 'g.bin', 'h.mp3', 'i'].filter(isMusicFile)).toEqual(['a.WAV', 'b.flac', 'c.opus', 'd.mdf', 'e.mds', 'f.cue', 'g.bin']);
    const f = new File([new Uint8Array(1)], 'x.wav');
    Object.defineProperty(f, 'webkitRelativePath', { value: 'cd/x.wav' });
    expect(filesAsMusic([f, new File([], 'y.wav')]).map(x => x.name)).toEqual(['cd/x.wav', 'y.wav']);
  });
});

describe('openMusic', () => {
  const resp = (status: number, body = '') => new Response(status === 200 ? body : 'нет', { status });
  it('server: манифест есть — дорожки с сервера (адрес, тип), read — fetch; 404 / сеть / битый манифест — «музыки нет», не ошибка', async () => {
    const text = JSON.stringify(manifestJson());
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return u.endsWith('music-manifest.json') ? resp(200, text) : u.endsWith('track03.opus') ? resp(200, 'OPUS') : resp(404); }) as typeof fetch;
    const o = await openMusic({ mode: 'server', base: '/music', fetch: f });
    expect(o.source.tracks()).toEqual([2, 3, 4]);
    expect(o.source.origin).toBe('server /music/');
    const ref = await o.source.open(3);
    expect(ref).toMatchObject({ url: '/music/track03.opus', type: 'audio/ogg' });
    ref.release();
    expect(await (await o.source.read(3)).text()).toBe('OPUS');
    await expect(o.source.read(2)).rejects.toThrow(/HTTP 404/);
    await expect(o.source.open(9)).rejects.toBeInstanceOf(MusicTrackMissing);
    expect(o.source.has(9)).toBe(false);
    const none = await openMusic({ mode: 'server', base: '/music/', fetch: (async () => resp(404)) as typeof fetch });
    expect(none.source.tracks()).toEqual([]);
    expect(none.manifest).toBeNull();
    expect(none.source.origin).toMatch(/cannot load.*404/);
    await expect(none.source.open(2)).rejects.toBeInstanceOf(MusicTrackMissing);
    await expect(none.source.read(2)).rejects.toBeInstanceOf(MusicTrackMissing);
    const net = await openMusic({ mode: 'server', base: '/music/', fetch: (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch });
    expect(net.source.origin).toMatch(/Failed to fetch/);
    const junk = await openMusic({ mode: 'server', base: '/music/', fetch: (async () => resp(200, '{"format":7}')) as typeof fetch });
    expect(junk.source.origin).toMatch(/unknown format/);
    expect(urls[0]).toBe('/music/music-manifest.json');
  });
  it('user: хранилище пусто — «музыки нет» + загрузчик; add → источник; forget; нет манифеста — «музыки нет» без загрузчика', async () => {
    const text = JSON.stringify(manifestJson());
    const store = memoryMusicStore();
    const f = (async () => resp(200, text)) as typeof fetch;
    const o = await openMusic({ mode: 'user', manifestUrl: './music-manifest.json', store, fetch: f });
    expect(o.source.tracks()).toEqual([]);
    expect(o.user).toBeDefined();
    expect((await o.user!.report()).missing).toEqual([2, 3, 4]);
    const r = await o.user!.add([wav(2), flac(4)]);
    expect(r.ok).toEqual([2, 4]);
    expect((await o.user!.source()).tracks()).toEqual([2, 4]);
    expect((await openMusic({ mode: 'user', manifestUrl: 'm', store, fetch: f })).source.tracks()).toEqual([2, 4]);
    await o.user!.forget();
    expect((await o.user!.source()).tracks()).toEqual([]);
    const none = await openMusic({ mode: 'user', manifestUrl: 'm', store, fetch: (async () => resp(404)) as typeof fetch });
    expect(none.user).toBeUndefined();
    expect(none.source.origin).toMatch(/404/);
    const thrown = await openMusic({ mode: 'user', manifestUrl: 'm', store, fetch: (async () => { throw 'offline'; }) as typeof fetch });
    expect(thrown.source.origin).toMatch(/offline/);
    // другой манифест — загруженное не считается
    const u2 = userMusic(await manifest({ source: 'v2' }), store);
    await o.user!.add([wav(2)]);
    expect((await u2.source()).tracks()).toEqual([]);
  });
});

