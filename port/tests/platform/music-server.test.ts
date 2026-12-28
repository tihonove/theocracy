// Музыка «с сервера» (этап 22): манифест (в git) = raw/audio; скрипт сжатия идемпотентен; плагин Vite отдаёт
// /music/music-manifest.json (только дорожки с файлами) и дорожки с Range; без файлов — 404 («музыки нет»).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { buildMusicManifest, formatMusicManifest, musicManifestPath, rawTracks, wavPcmSums } from '../../src/platform/node/music-manifest.ts';
import { musicHandler, musicPlugin, servedMusicManifest } from '../../src/platform/node/music-plugin.ts';
import { siteManifest } from '../../src/platform/node/site-manifest.ts';
import { MUSIC_MANIFEST_FILE, parseMusicManifest, type MusicManifestJson } from '../../src/platform/music.ts';
import { wavHeader } from '../../src/platform/music-formats.ts';
import { has, hex, manifestJson, pcm, REAL } from './music-lib.ts';

const tmp = mkdtempSync(join(tmpdir(), 'theo-music-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const ENV = ['THEO_RAW_AUDIO', 'THEO_MUSIC_MDS', 'THEO_MUSIC_DIR', 'THEO_MUSIC_MANIFEST'] as const;
const saved = Object.fromEntries(ENV.map(k => [k, process.env[k]]));
afterEach(() => { for (const k of ENV) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
const opusenc = spawnSync('opusenc', ['--version']).status === 0;

describe('манифест музыки', () => {
  it.skipIf(!has(REAL.audio))('в git = raw/audio (sha256/MD5 PCM, длины) и = сжатым в work/22-music (размер, sha256), если они есть', () => {
    const git = readFileSync(musicManifestPath(), 'utf8');
    const now = buildMusicManifest({ encode: false });
    const j = JSON.parse(git) as MusicManifestJson;
    expect(now.tracks.map(t => [t.track, t.samples, t.pcmSha256, t.pcmMd5])).toEqual(j.tracks.map(t => [t.track, t.samples, t.pcmSha256, t.pcmMd5]));
    expect(j.tracks.map(t => t.track)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    if (has(REAL.music)) expect(formatMusicManifest({ ...now, codec: { ...now.codec, encoder: j.codec.encoder } })).toBe(git);
    expect(j.codec).toMatchObject({ name: 'opus', container: 'ogg', bitrateKbps: 96 });
    expect(j.image).toEqual({ name: 'THEOCRACY_DISC2.mdf', size: 765053856, sectorSize: 2352 });
  });

  it('синтетика: суммы PCM; без сжатия — size/sha из старого манифеста; со сжатием — файлы, повтор — без пересжатия', () => {
    const raw = join(tmp, 'raw'), out = join(tmp, 'out');
    mkdirSync(raw, { recursive: true });
    for (const t of [2, 3]) writeFileSync(join(raw, `track0${t}.wav`), Buffer.concat([wavHeader(pcm(t).length), pcm(t)]));
    writeFileSync(join(raw, 'notes.txt'), 'x');
    Object.assign(process.env, { THEO_RAW_AUDIO: raw, THEO_MUSIC_DIR: out, THEO_MUSIC_MDS: join(tmp, 'none.mds'), THEO_MUSIC_MANIFEST: join(tmp, 'm.json') });
    expect([...rawTracks().keys()]).toEqual([2, 3]);
    expect(wavPcmSums(join(raw, 'track02.wav'))).toEqual({ samples: pcm(2).length / 4, sectors: 3, pcmSha256: hex('sha256', pcm(2)), pcmMd5: hex('md5', pcm(2)) });
    const old = manifestJson();
    writeFileSync(join(tmp, 'm.json'), JSON.stringify(old));
    const a = buildMusicManifest({ encode: false });
    expect(a.tracks.map(t => [t.track, t.size, t.lba])).toEqual([[2, 102, old.tracks[0].lba], [3, 103, old.tracks[1].lba]]);
    expect(a.image).toEqual(old.image);
    if (!opusenc) return;
    const log: string[] = [];
    const b = buildMusicManifest({ encode: true, log: s => log.push(s) });
    expect(log.filter(s => s.startsWith('сжимаю')).length).toBe(2);
    expect(existsSync(join(out, 'track02.opus'))).toBe(true);
    writeFileSync(join(tmp, 'm.json'), formatMusicManifest(b));
    log.length = 0;
    const c = buildMusicManifest({ encode: true, log: s => log.push(s) });
    expect(log).toEqual(['дорожка 2: без изменений', 'дорожка 3: без изменений']);
    expect(c).toEqual(b);
  });

  it('ошибки: нет дорожек; не CD-DA', () => {
    Object.assign(process.env, { THEO_RAW_AUDIO: join(tmp, 'nothing') });
    expect(() => buildMusicManifest({ encode: false })).toThrow(/Нет дорожек WAV/);
    const bad = join(tmp, 'bad.wav');
    writeFileSync(bad, Buffer.concat([wavHeader(8, 22050), Buffer.alloc(8)]));
    expect(() => wavPcmSums(bad)).toThrow(/не WAV CD-DA/);
  });
});

// ---------------------------------------------------------------- плагин

interface Res { statusCode: number; headers: Record<string, string>; body: Promise<Buffer> }
function call(h: ReturnType<typeof musicHandler>, url: string, range?: string): Res {
  const s = new PassThrough();
  const chunks: Buffer[] = [];
  s.on('data', c => chunks.push(c));
  const r = Object.assign(s, { statusCode: 200, headers: {} as Record<string, string>, setHeader(k: string, v: string) { r.headers[k.toLowerCase()] = v; } });
  const body = new Promise<Buffer>(ok => s.on('finish', () => ok(Buffer.concat(chunks))));
  h({ url, headers: range ? { range } : {} } as never, r as never, () => {});
  return Object.assign(r, { body }) as unknown as Res;
}

describe('плагин /music/', () => {
  const dir = join(tmp, 'served'), mpath = join(tmp, 'served.json');
  beforeAll(() => {
    mkdirSync(dir, { recursive: true });
    const j = manifestJson();
    writeFileSync(join(dir, 'track02.opus'), Buffer.alloc(102, 7)); // размер как в манифесте
    writeFileSync(join(dir, 'track03.opus'), Buffer.alloc(5)); // размер другой — не отдаётся
    writeFileSync(mpath, JSON.stringify(j));
  });
  const h = () => musicHandler(() => dir, () => mpath);

  it('манифест — только дорожки с файлами нужного размера; нет файлов / манифеста — null и 404', async () => {
    const m = servedMusicManifest(dir, mpath)!;
    expect([...m.files]).toEqual(['track02.opus']);
    const r = call(h(), '/' + MUSIC_MANIFEST_FILE);
    const pm = await parseMusicManifest((await r.body).toString());
    expect([...pm.byTrack.keys()]).toEqual([2]);
    expect(r.headers['content-type']).toMatch(/json/);
    expect(servedMusicManifest(join(tmp, 'empty'), mpath)).toBeNull();
    expect(servedMusicManifest(dir, join(tmp, 'nope.json'))).toBeNull();
    const none = call(musicHandler(() => join(tmp, 'empty'), () => mpath), '/' + MUSIC_MANIFEST_FILE);
    expect(none.statusCode).toBe(404);
    expect(call(h(), '/track03.opus').statusCode).toBe(404);
    expect(call(h(), '/../served.json').statusCode).toBe(404);
  });
  it('дорожка целиком и по Range (a-b, a-, -n); вне файла — 416', async () => {
    const all = call(h(), '/track02.opus?x=1');
    expect((await all.body).length).toBe(102);
    expect(all.headers).toMatchObject({ 'content-type': 'audio/ogg', 'accept-ranges': 'bytes', 'content-length': '102' });
    const a = call(h(), '/track02.opus', 'bytes=10-19');
    expect(a.statusCode).toBe(206);
    expect(a.headers['content-range']).toBe('bytes 10-19/102');
    expect((await a.body).length).toBe(10);
    expect((await call(h(), '/track02.opus', 'bytes=100-').body).length).toBe(2);
    expect((await call(h(), '/track02.opus', 'bytes=-5').body).length).toBe(5);
    expect((await call(h(), '/track02.opus', 'bytes=0-999').body).length).toBe(102);
    const bad = call(h(), '/track02.opus', 'bytes=200-');
    expect(bad.statusCode).toBe(416);
    expect(bad.headers['content-range']).toBe('bytes */102');
  });
  it('плагин: /music/ в дев-сервере и preview; в сборку — только music-manifest.json', () => {
    const p = musicPlugin();
    const used: string[] = [];
    const server = { middlewares: { use: (u: string) => used.push(u) } };
    (p.configureServer as (s: unknown) => void)(server);
    (p.configurePreviewServer as (s: unknown) => void)(server);
    expect(used).toEqual(['/music/', '/' + MUSIC_MANIFEST_FILE, '/music/']); // дев (+ манифест «принеси свои»), preview
    const emitted: string[] = [];
    (p.generateBundle as (this: unknown) => void).call({ emitFile: (f: { fileName: string }) => emitted.push(f.fileName) });
    expect(emitted).toEqual(existsSync(musicManifestPath()) ? [MUSIC_MANIFEST_FILE] : []);
  });
  it('этап 102: дев-сервер отдаёт /music-manifest.json тем же текстом, что сборка (режим user); нет манифеста — 404, не страница', async () => {
    const routes = new Map<string, ReturnType<typeof musicHandler>>();
    (musicPlugin().configureServer as (s: unknown) => void)({ middlewares: { use: (u: string, f: ReturnType<typeof musicHandler>) => routes.set(u, f) } });
    const route = routes.get('/' + MUSIC_MANIFEST_FILE)!;
    process.env.THEO_MUSIC_MANIFEST = mpath;
    const r = call(route, '/');
    expect(r.headers['content-type']).toMatch(/json/);
    expect((await r.body).toString()).toBe(siteManifest(readFileSync(mpath, 'utf8')));
    process.env.THEO_MUSIC_MANIFEST = join(tmp, 'nope.json');
    expect(call(route, '/').statusCode).toBe(404);
  });
});
