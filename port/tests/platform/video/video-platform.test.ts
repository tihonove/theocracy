// Этап 61, платформа роликов (критерии 2, 4): манифест роликов Prophecy, хранилище в памяти, фоновая очередь перекодирования
// (порядок показа, приоритет запрошенного, возобновление после «перезагрузки», ошибка одного ролика, нет кодировщика),
// набор «ролики» в реестре, импорт роликов тем же действием (образ iso9660 с movie/ рядом с setup.exe, папка, zip; без
// movie/ — «роликов нет»), библиотека (get, забыть, локальный режим с «дев-сервером»), плагин дев-сервера.
// Перекодировщик — подставной (WebCodecs в node нет; настоящий — e2e build-user-video61.spec.ts). Ролик в образах —
// фикстура synth.mpg (ffmpeg testsrc, не данные игры).
import { SAVES_RESERVE_BYTES } from '../../../src/platform/quota.ts';
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Writable } from 'node:stream';
import { sha256Hex } from '../../../src/platform/files.ts';
import { importAny } from '../../../src/platform/import-any.ts';
import { memoryStore } from '../../../src/platform/store.ts';
import { sourceEntriesFromFiles, type SourceEntry } from '../../../src/platform/source.ts';
import { parseGameManifest, type GameManifest, type GameManifestJson } from '../../../src/platform/upload.ts';
import { memorySetIndex, setRegistry, setsLine, VIDEO_SET_ID, videoSetRecord } from '../../../src/platform/sets.ts';
import { formatBytes, type StorageProbe } from '../../../src/platform/quota.ts';
import { clipSpec, orderOf, VIDEO_CLIPS, VIDEO_MANIFEST_ID, VIDEO_ORDER, videoMatch, videoNameOf } from '../../../src/platform/video/manifest.ts';
import { memoryVideoStore, storedBytes, type ClipRecord, type VideoStore } from '../../../src/platform/video/store.ts';
import { TransientError, VideoQueue, videoProgressLine, type Transcoder } from '../../../src/platform/video/queue.ts';
import { copyVideoSources, findVideoSources, videoCopyLine, type VideoSource } from '../../../src/platform/video/import.ts';
import { createVideoLibrary, type VideoLibraryHandle } from '../../../src/platform/video/library-core.ts';
import { pageSlot, setPageSlot } from '../../../src/platform/video/page-slot.ts';
import { memoryVideoLibrary, noVideos } from '../../../src/platform/video/library.ts';
import { servedVideos, videoHandler, videoPlugin, VIDEO_URL } from '../../../src/platform/node/video-plugin.ts';
import { enc, makeIso, makeMds, makeWise, peStub, rawData, rnd } from '../../lib/disc-write.ts';
import { makeZip } from '../../lib/zip-write.ts';

const here = dirname(fileURLToPath(import.meta.url));
const SYNTH = new Uint8Array(readFileSync(join(here, 'fixtures/synth.mpg')));
const blobOf = (b: Uint8Array) => new Blob([b as Uint8Array<ArrayBuffer>]);

/** Подставной перекодировщик: WebM — «webm:<имя>:<байт исходника>»; failOn — ролики с ошибкой; log — порядок. */
function fakeTranscoder(o: { failOn?: string[]; log?: string[]; gate?: Promise<void> } = {}): Transcoder {
  return async job => {
    o.log?.push(job.name);
    job.onProgress(0.5);
    if (o.gate) await o.gate;
    if (job.signal.aborted) throw new Error('прервано');
    if (o.failOn?.includes(job.name)) throw new Error(`битый поток ${job.name}`);
    return { webm: new Blob([`webm:${job.name}:${job.source.size}`], { type: 'video/webm' }), durationMs: 1000, width: 64, height: 48, codec: 'vp8' };
  };
}
const rec = (name: string, sha = 'x' + name, bytes = 10): ClipRecord =>
  ({ name, state: 'source', origin: 'тест', sourceBytes: bytes, sourceSha: sha, match: 'other', date: '2026-12-13T00:00:00Z' });
async function seed(store: VideoStore, names: string[]): Promise<void> {
  for (const n of names) await store.putSource(rec(n), new Blob([`src:${n}`]));
}

describe('манифест роликов Prophecy', () => {
  it('10 роликов в порядке показа; имя по пути — только movie/<имя>.mpg из манифеста, без учёта регистра', () => {
    expect(VIDEO_ORDER.slice(0, 10)).toEqual(['ubi_logo', 'logo', 'intro', 'josda', 'scroll', 'dragon', 'armory', 'tworings', 'spain', 'end']); // число: 10 роликов Prophecy; дальше — уроки туториала (этап 97)
    expect(VIDEO_CLIPS.reduce((a, c) => a + c.size, 0)).toBe(104_417_320); // research.md §3.3: нужны Prophecy — 104 417 320 байт
    expect(videoNameOf('movie/intro.mpg')).toBe('intro');
    expect(videoNameOf('THEOCRACY_DISC2 (дорожка данных).iso/MOVIE/INTRO.MPG')).toBe('intro');
    expect(videoNameOf('Theo\\movie\\Ubi_Logo.mpg')).toBe('ubi_logo');
    expect(videoNameOf('movie/start.mpg')).toBeUndefined(); // Chronicles — не нужен
    expect(videoNameOf('movie/tutorial/tutorial1.mpg')).toBe('tutorial1'); // этап 97: уроки туториала — тот же набор (tests/tutorial-97-video.test.ts)
    expect(videoNameOf('intro.mpg')).toBeUndefined();
    expect(videoNameOf('movie/intro.avi')).toBeUndefined();
    expect(clipSpec('INTRO')?.seconds).toBe(49.75);
    expect(orderOf('end')).toBe(9);
    expect(orderOf('start')).toBe(VIDEO_ORDER.length); // неизвестные — в конец (этап 97: после уроков туториала)
    const s = VIDEO_CLIPS[2];
    expect(videoMatch('intro', s.size, s.sha256)).toBe('same');
    expect(videoMatch('intro', s.size, 'ff')).toBe('other');
    expect(videoMatch('nope', 1, 'ff')).toBe('other');
  });

  it('таблица в коде = stages/61-video/out/video-manifest.json; есть raw/video — sha256 файлов совпадают', () => {
    const out = JSON.parse(readFileSync(resolve(here, '../../../../stages/61-video/out/video-manifest.json'), 'utf8')) as
      { id: string; clips: { name: string; size: number; sha256: string; seconds: number }[] };
    expect(out.id).toBe(VIDEO_MANIFEST_ID);
    expect(out.clips.map(c => ({ name: c.name, size: c.size, sha256: c.sha256, seconds: c.seconds }))).toEqual(VIDEO_CLIPS);
    const dir = process.env.VIDEO_DIR ?? join(homedir(), 'workspace/theocracy/raw/video');
    if (!existsSync(join(dir, 'intro.mpg'))) return;
    for (const c of VIDEO_CLIPS.slice(0, 2)) { // число: два маленьких — быстро; все — скрипт gen-video-manifest.ts
      const b = readFileSync(join(dir, `${c.name}.mpg`));
      expect(createHash('sha256').update(b).digest('hex'), c.name).toBe(c.sha256);
    }
  });
});

describe('хранилище роликов (память)', () => {
  it('исходник → готов (исходник удалён) → байты; заменённый или забытый исходник не перезаписывается', async () => {
    const st = memoryVideoStore();
    await st.putSource(rec('intro', 'a', 100), new Blob(['x'.repeat(100)]));
    expect((await st.source('intro'))?.size).toBe(100);
    expect(await st.ready('intro')).toBeUndefined();
    expect(storedBytes(await st.list())).toBe(100);
    expect(await st.putReady('intro', 'b', new Blob(['w']), {})).toBe(false); // другой исходник
    expect(await st.putReady('intro', 'a', new Blob(['webm']), { durationMs: 5 })).toBe(true);
    expect(await st.source('intro')).toBeUndefined();
    expect(await (await st.ready('intro'))!.text()).toBe('webm');
    expect(await st.get('intro')).toMatchObject({ state: 'ready', webmBytes: 4, durationMs: 5 });
    expect(storedBytes(await st.list())).toBe(4);
    expect(await st.putReady('intro', 'a', new Blob(['again']), {})).toBe(false); // уже не source
    await st.putSource(rec('logo', 'c'), new Blob(['s']));
    expect(await st.setError('logo', 'c', 'битый')).toBe(true);
    expect(await st.get('logo')).toMatchObject({ state: 'error', error: 'битый' });
    expect(await st.source('logo')).toBeUndefined();
    expect(await st.setError('nope', 'c', 'x')).toBe(false);
    await st.clear();
    expect(await st.list()).toEqual([]);
  });
});

describe('очередь перекодирования', () => {
  it('замечание 64: после ролика не остаётся запаса под сохранения — ролик не пишется, очередь стоит, исходник цел', async () => {
    const st = memoryVideoStore(), log: string[] = [];
    await seed(st, ['ubi_logo', 'logo']);
    const storage = { estimate: async () => ({ usage: 1000, quota: 1000 + SAVES_RESERVE_BYTES }), persist: async () => null, persisted: async () => null };
    const q = new VideoQueue(st, fakeTranscoder({ log }), { storage });
    await q.kick();
    expect(log).toEqual(['ubi_logo']); // перекодировал один — и остановился, ничего не записав
    expect((await st.list()).every(r => r.state === 'source')).toBe(true);
    expect(await st.source('ubi_logo')).toBeDefined();
    expect(q.lowSpace).toBe(true);
    const roomy = { ...storage, estimate: async () => ({ usage: 0, quota: 10 * SAVES_RESERVE_BYTES }) };
    await new VideoQueue(st, fakeTranscoder(), { storage: roomy }).kick(); // место освободили — «перезагрузка»
    expect((await st.list()).every(r => r.state === 'ready')).toBe(true);
  });
  it('порядок показа, а не порядок копирования; WebM в хранилище, исходники удалены; ход и строка', async () => {
    const st = memoryVideoStore(), log: string[] = [];
    await seed(st, ['end', 'spain', 'intro', 'ubi_logo', 'logo']);
    const lines: string[] = [];
    const q = new VideoQueue(st, fakeTranscoder({ log }), { seconds: n => clipSpec(n)?.seconds });
    q.subscribe(() => lines.push(videoProgressLine(q.progress())));
    await q.kick();
    expect(log).toEqual(['ubi_logo', 'logo', 'intro', 'spain', 'end']);
    expect((await st.list()).every(r => r.state === 'ready')).toBe(true);
    expect(await (await st.ready('intro'))!.text()).toBe('webm:intro:9');
    expect(await st.source('intro')).toBeUndefined();
    expect(lines).toContain('movies: 1 of 5 — ubi_logo, 0%');
    expect(lines).toContain('movies: 1 of 5 — ubi_logo, 50%');
    expect(lines).toContain('movies: 5 of 5 — end, 50%');
    expect(lines.at(-1)).toBe('movies: 5 of 5 ready');
    expect(q.progress()).toMatchObject({ encoder: 'yes', total: 5, ready: 5, pending: 0, errors: 0 });
  });

  it('приоритет: ролик, который просил проигрыватель, — следующим', async () => {
    const st = memoryVideoStore(), log: string[] = [];
    await seed(st, ['ubi_logo', 'logo', 'intro', 'end']);
    let open!: () => void;
    const gate = new Promise<void>(r => { open = r; });
    const q = new VideoQueue(st, fakeTranscoder({ log, gate }));
    const run = q.kick();
    await new Promise(r => setTimeout(r, 10));
    q.prefer('end');
    open();
    await run;
    expect(log).toEqual(['ubi_logo', 'end', 'logo', 'intro']);
  });

  it('ошибка одного ролика — помечен error, остальные идут; исключений наружу нет', async () => {
    const st = memoryVideoStore(), log: string[] = [];
    await seed(st, ['ubi_logo', 'logo', 'intro']);
    const settled: string[] = [];
    const q = new VideoQueue(st, fakeTranscoder({ log, failOn: ['logo'] }), { onSettled: r => { settled.push(`${r.name}:${r.state}`); throw new Error('реестр упал'); } });
    await q.kick();
    expect(log).toEqual(['ubi_logo', 'logo', 'intro']);
    expect(await st.get('logo')).toMatchObject({ state: 'error', error: 'битый поток logo' });
    expect(settled).toEqual(['ubi_logo:ready', 'logo:error', 'intro:ready']);
    expect(videoProgressLine(q.progress())).toBe('movies: 2 of 3 ready, 1 failed');
    // the source file is not in storage — тоже ошибка ролика
    await st.putSource(rec('end'), new Blob(['s']));
    const broken: VideoStore = { ...st, source: async () => undefined };
    await new VideoQueue(broken, fakeTranscoder()).kick();
    expect(await st.get('end')).toMatchObject({ state: 'error', error: 'the source file is not in storage' });
  });

  it('временная ошибка (воркер не загрузился, страница уходит) — ролик не error, ждёт следующего открытия', async () => {
    const st = memoryVideoStore();
    await seed(st, ['ubi_logo', 'logo']);
    const log: string[] = [];
    const t: Transcoder = async job => { log.push(job.name); if (job.name === 'ubi_logo') throw new TransientError('воркер не запустился'); return fakeTranscoder()(job); };
    const q = new VideoQueue(st, t);
    await q.kick();
    expect(log).toEqual(['ubi_logo', 'logo']);
    expect((await st.get('ubi_logo'))?.state).toBe('source');
    expect((await st.get('logo'))?.state).toBe('ready');
    await new VideoQueue(st, fakeTranscoder()).kick(); // «перезагрузка»
    expect((await st.get('ubi_logo'))?.state).toBe('ready');
  });

  it('хранилище не даёт пометить ошибку — ролик не крутится по кругу', async () => {
    const st = memoryVideoStore();
    await seed(st, ['intro']);
    const bad: VideoStore = { ...st, setError: async () => { throw new Error('IDB'); } };
    const log: string[] = [];
    await new VideoQueue(bad, fakeTranscoder({ log, failOn: ['intro'] })).kick();
    expect(log).toEqual(['intro']);
    expect((await st.get('intro'))?.state).toBe('source');
  });

  it('возобновление: «перезагрузка» посреди очереди — новая очередь докодирует оставшиеся', async () => {
    const st = memoryVideoStore();
    await seed(st, ['ubi_logo', 'logo', 'intro']);
    let open!: () => void;
    const gate = new Promise<void>(r => { open = r; });
    const q1 = new VideoQueue(st, fakeTranscoder({ gate }));
    const run = q1.kick();
    await new Promise(r => setTimeout(r, 10));
    q1.stop(); // «страница закрыта» посреди ubi_logo
    open();
    await run;
    expect((await st.list()).map(r => r.state)).toEqual(['source', 'source', 'source']);
    expect(await q1.kick()).toBeUndefined(); // остановлена — не берёт
    const log: string[] = [];
    await new VideoQueue(st, fakeTranscoder({ log })).kick();
    expect(log).toEqual(['ubi_logo', 'logo', 'intro']);
    expect((await st.list()).every(r => r.state === 'ready')).toBe(true);
  });

  it('нет кодировщика — ничего не берётся; строка «браузер не умеет кодировать»', async () => {
    const st = memoryVideoStore();
    await seed(st, ['intro']);
    const q = new VideoQueue(st, undefined);
    await q.kick();
    expect((await st.get('intro'))?.state).toBe('source');
    expect(q.progress().encoder).toBe('no');
    expect(videoProgressLine(q.progress())).toBe('movies: this browser cannot encode video — the game runs without them');
    expect(videoProgressLine({ encoder: 'yes', total: 0, ready: 0, errors: 0, pending: 0 })).toBe('');
    expect(videoProgressLine({ encoder: 'yes', total: 2, ready: 1, errors: 0, pending: 1 })).toBe('movies: 1 of 2 ready, the rest are waiting');
    expect(videoProgressLine({ encoder: 'yes', total: 2, ready: 0, errors: 0, pending: 0, copying: { done: 1, total: 10, name: 'logo' } }))
      .toBe('movies: copying 2 of 10 — logo');
  });
});

describe('набор «ролики» в реестре', () => {
  it('запись: файлов, байт, как эталон / другая версия / нет, готово; строка наборов; удаление — через владельца', async () => {
    const intro = VIDEO_CLIPS[2];
    const recs: ClipRecord[] = [
      { ...rec('intro', intro.sha256, intro.size), match: 'same', state: 'ready', webmBytes: 7_000_000 },
      { ...rec('logo', 'zz', 4_000_000) },
      { ...rec('end'), state: 'error' },
    ];
    expect(videoSetRecord(VIDEO_MANIFEST_ID, 10, [], { kind: 'x', name: 'y' })).toBeNull();
    const r = videoSetRecord(VIDEO_MANIFEST_ID, 10, recs, { kind: 'mdf+mds (D.mdf) → iso9660 (D.iso)', name: 'movie/' }, 'T')!;
    expect(r).toEqual({ id: VIDEO_SET_ID, kind: 'video', source: { kind: 'mdf+mds (D.mdf) → iso9660 (D.iso)', name: 'movie/' }, manifestId: VIDEO_MANIFEST_ID,
      files: 2, bytes: 11_000_000, match: { same: 1, other: 1, missing: 8 }, complete: false, ready: 1, date: 'T' });
    expect(setsLine([r], formatBytes)).toBe('stored: movies — 2 files, 10 MB (1 exact, 1 from another version, 8 missing, 1 of 2 ready; mdf+mds (D.mdf) → iso9660 (D.iso))');
    const cleared: string[] = [];
    const reg = setRegistry(memorySetIndex(), { video: { clear: async () => { cleared.push('video'); } } });
    await reg.record(r);
    await reg.remove(VIDEO_SET_ID);
    expect(cleared).toEqual(['video']);
    expect(await reg.list()).toEqual([]);
  });
});

// ---------------------------------------------------------------- импорт

const GAME: Record<string, Uint8Array> = {
  'data/campaign/init.dat': rnd(3000, 1).map(x => x & 7), 'data/selap.txt': enc('SELAP'), 'data/8/Map.raw': rnd(500, 2),
};
async function gameManifest(): Promise<GameManifest> {
  const files: GameManifestJson['files'] = [];
  for (const [p, b] of Object.entries(GAME)) files.push([p, await sha256Hex(b), 1]);
  return parseGameManifest(JSON.stringify({ format: 1, source: 'тест', files } satisfies GameManifestJson));
}
const setup = () => makeWise(Object.entries(GAME).map(([p, data]) => ({ target: '%MAINDIR%\\' + p.replace(/\//g, '\\'), data })));
const MOVIES = ['intro', 'ubi_logo', 'end'];
/** Диск: setup.EXE + movie/*.mpg (synth) + start (не нужен Prophecy) и movie/tutorial/ без роликов (уроки — этап 97, свой тест). */
const disc = (movies = MOVIES) => makeIso([{ path: 'setup.EXE', data: setup() }, { path: 'Autorun.exe', data: peStub() },
  ...movies.map(n => ({ path: `movie/${n}.mpg`, data: SYNTH })), { path: 'movie/start.mpg', data: SYNTH },
  { path: 'movie/tutorial/readme.txt', data: SYNTH }], { joliet: true, label: 'THEOCRACY_DISC2' });
const files = (fs: Record<string, Uint8Array>) => sourceEntriesFromFiles(Object.entries(fs).map(([name, b]) => ({ name, blob: blobOf(b) })));
const probe = (quota: number): StorageProbe => ({ estimate: async () => ({ usage: 0, quota }), persist: async () => true, persisted: async () => false });

async function setupLib(o: { transcoder?: Transcoder | null; storage?: StorageProbe } = {}) {
  const store = memoryVideoStore(), index = memorySetIndex();
  let lib: VideoLibraryHandle | undefined;
  const sets = setRegistry(index, { video: { clear: () => lib!.forget() } });
  lib = createVideoLibrary({ store, transcoder: o.transcoder === null ? undefined : o.transcoder ?? fakeTranscoder(), sets, storage: o.storage });
  return { store, sets, lib, manifest: await gameManifest() };
}

describe('импорт роликов тем же действием', () => {
  it('.iso: ролики — файлы iso9660 рядом с setup.exe (не в Wise); только нужные; фоном; WebM готовы; набор «ролики»', async () => {
    const { lib, sets, manifest, store } = await setupLib();
    const r = await importAny(files({ 'THEO.iso': disc() }), { manifest, store: memoryStore(), sets, videos: lib });
    expect(r.game?.complete).toBe(true);
    expect(r.videoSources.map(v => v.name)).toEqual(['ubi_logo', 'intro', 'end']);
    expect(r.videoSources[0]).toMatchObject({ path: 'movie/ubi_logo.mpg', size: SYNTH.length, origin: 'iso9660 (THEO.iso)' });
    expect(r.videoNote).toBe('movies: 3 of 10 found — copying to browser storage in the background, no need to wait');
    const rep = await r.videos!;
    expect(rep).toMatchObject({ copied: ['ubi_logo', 'intro', 'end'], kept: [], same: [], errors: [] });
    expect(videoCopyLine(rep, 3)).toBe('movies: 3 of 10 found; 3 copied — being converted in the background, no need to wait; 3 from another version');
    await lib.settled();
    const b = await lib.get('intro');
    expect(await b!.text()).toBe(`webm:intro:${SYNTH.length}`);
    expect(await lib.get('INTRO')).toBeDefined();
    expect(await lib.get('josda')).toBeUndefined();
    expect((await store.get('intro'))).toMatchObject({ state: 'ready', match: 'other', sourceSha: await sha256Hex(SYNTH), origin: 'iso9660 (THEO.iso)' });
    const set = (await sets.get(VIDEO_SET_ID))!;
    expect(set).toMatchObject({ kind: 'video', files: 3, ready: 3, match: { same: 0, other: 3, missing: 7 }, source: { kind: 'iso9660 (THEO.iso)', name: 'movie/' } });
    expect(set.bytes).toBe(storedBytes(await store.list()));
    // повторный импорт того же диска — ролики не копируются заново
    const again = await importAny(files({ 'THEO.iso': disc() }), { manifest, store: memoryStore(), sets, videos: lib });
    expect(await again.videos).toMatchObject({ copied: [], kept: ['ubi_logo', 'intro', 'end'] });
    // «забыть ролики» через реестр
    await sets.remove(VIDEO_SET_ID);
    expect(await store.list()).toEqual([]);
    expect(await lib.get('intro')).toBeUndefined();
  });

  it('.mdf + .mds: ролики читаются из дорожки данных (секторы по 2352)', async () => {
    const { lib, sets, manifest } = await setupLib();
    const i = disc(['logo']);
    const mds = makeMds([{ audio: false, sectors: i.length / 2048 }]); // число: сектор ISO
    const r = await importAny(files({ 'D.mdf': rawData(i), 'D.mds': mds }), { manifest, store: memoryStore(), sets, videos: lib });
    expect(r.videoSources.map(v => [v.name, v.origin])).toEqual([['logo', 'mdf+mds (D.mdf) → iso9660 (D (data track).iso)']]);
    await r.videos;
    await lib.settled();
    expect(await (await lib.get('logo'))!.text()).toBe(`webm:logo:${SYNTH.length}`);
  });

  it('папка установки с movie/ и zip с movie/', async () => {
    const folder = { ...Object.fromEntries(Object.entries(GAME).map(([p, b]) => [`Theo/${p}`, b])), 'Theo/movie/josda.mpg': SYNTH };
    const a = await setupLib();
    const r = await importAny(files(folder), { manifest: a.manifest, store: memoryStore(), sets: a.sets, videos: a.lib });
    expect(r.videoSources.map(v => [v.name, v.origin])).toEqual([['josda', 'files']]);
    await r.videos; await a.lib.settled();
    expect(await a.lib.get('josda')).toBeDefined();

    const b = await setupLib();
    const zip = makeZip([...Object.entries(GAME).map(([p, data]) => ({ path: `Theo/${p}`, data })), { path: 'Theo/movie/armory.mpg', data: SYNTH }]);
    const z = await importAny(files({ 'theo.zip': zip }), { manifest: b.manifest, store: memoryStore(), sets: b.sets, videos: b.lib });
    expect(z.videoSources.map(v => [v.name, v.origin])).toEqual([['armory', 'zip (theo.zip)']]);
    await z.videos; await b.lib.settled();
    expect(await b.lib.get('armory')).toBeDefined();
  });

  it('без movie/ (.iso, папка) — «роликов нет», без ошибки; нет кодировщика — исходники не копируются', async () => {
    const a = await setupLib();
    const r = await importAny(files({ 'THEO.iso': disc([]) }), { manifest: a.manifest, store: memoryStore(), sets: a.sets, videos: a.lib });
    expect(r.game?.complete).toBe(true);
    expect(r.videoSources).toEqual([]);
    expect(r.videos).toBeNull();
    expect(r.videoNote).toBe('no movies in your selection (no movie/ folder) — the game runs without them');
    expect(await a.sets.get(VIDEO_SET_ID)).toBeUndefined();

    const n = await setupLib({ transcoder: null });
    const r2 = await importAny(files({ 'THEO.iso': disc() }), { manifest: n.manifest, store: memoryStore(), sets: n.sets, videos: n.lib });
    expect(r2.videos).toBeNull();
    expect(r2.videoNote).toBe('movies: this browser cannot encode video — the game runs without them');
    expect(await n.store.list()).toEqual([]);
    expect(await n.lib.importSources(r2.videoSources)).toMatchObject({ copied: [] });
    // без библиотеки роликов — молча
    const r3 = await importAny(files({ 'THEO.iso': disc() }), { manifest: n.manifest, store: memoryStore() });
    expect([r3.videos, r3.videoNote]).toEqual([null, '']);
    // ничего не нашлось — ни строки о роликах
    const r4 = await importAny(files({ 'x.txt': enc('x') }), { manifest: n.manifest, store: memoryStore(), videos: n.lib });
    expect(r4.videoNote).toBe('');
  });

  it('ошибка одного ролика при перекодировании — он error, остальные готовы; ошибка чтения — в отчёте', async () => {
    const a = await setupLib({ transcoder: fakeTranscoder({ failOn: ['intro'] }) });
    const r = await importAny(files({ 'THEO.iso': disc() }), { manifest: a.manifest, store: memoryStore(), sets: a.sets, videos: a.lib });
    await r.videos; await a.lib.settled();
    expect((await a.store.list()).map(x => `${x.name}:${x.state}`).sort()).toEqual(['end:ready', 'intro:error', 'ubi_logo:ready']);
    expect(await a.lib.get('intro')).toBeUndefined();
    expect(await a.sets.get(VIDEO_SET_ID)).toMatchObject({ files: 2, ready: 2, match: { missing: 8 } });
    const bad: VideoSource = { name: 'logo', path: 'movie/logo.mpg', size: 10, origin: 'x',
      entry: { path: 'movie/logo.mpg', size: 10, read: async () => { throw new Error('сектор не читается'); }, access: () => ({ size: 10, read: async () => { throw new Error('сектор не читается'); } }) } };
    const short: VideoSource = { name: 'josda', path: 'movie/josda.mpg', size: 10, origin: 'x',
      entry: { path: 'movie/josda.mpg', size: 10, read: async () => new Uint8Array(4), access: () => ({ size: 10, read: async () => new Uint8Array(4) }) } };
    const rep = await copyVideoSources([bad, short], a.store);
    expect(rep.errors).toEqual(['logo: сектор не читается', 'josda: read 4 of 10 bytes']);
    expect(videoCopyLine(rep, 2)).toBe('movies: 2 of 10 found; errors: logo: сектор не читается; josda: read 4 of 10 bytes');
  });

  it('место: заранее не хватает — не копируется, понятная строка; при записи кончилось — стоп', async () => {
    const a = await setupLib({ storage: probe(1000) });
    const r = await importAny(files({ 'THEO.iso': disc() }), { manifest: a.manifest, store: memoryStore(), videos: a.lib, storage: probe(1000) });
    const rep = await r.videos!;
    expect(rep.copied).toEqual([]);
    expect(rep.quota).toMatch(/Not enough browser storage for the movies \(3\)/);
    expect(videoCopyLine(rep, 3)).toMatch(/^movies: 3 of 10 found; Not enough browser storage/);
    const st = memoryVideoStore();
    const full: VideoStore = { ...st, putSource: async () => { throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); } };
    const srcs = findVideoSources([{ entries: files({ 'movie/intro.mpg': SYNTH, 'movie/end.mpg': SYNTH }), origin: 'files' }]);
    const rep2 = await copyVideoSources(srcs, full);
    expect(rep2).toMatchObject({ copied: [], quota: 'not enough browser storage for the movie intro' });
  });

  it('findVideoSources: один ролик — первая находка; размер без size — по манифесту', () => {
    const e = (path: string, size?: number): SourceEntry => ({ path, size, read: async () => new Uint8Array(0) });
    const got = findVideoSources([{ entries: [e('movie/end.mpg', 5), e('movie/x.mpg', 1)], origin: 'a' }, { entries: [e('MOVIE/END.MPG', 7), e('m/movie/logo.mpg')], origin: 'b' }]);
    expect(got.map(g => [g.name, g.size, g.origin])).toEqual([['logo', clipSpec('logo')!.size, 'b'], ['end', 5, 'a']]);
  });
});

describe('библиотека роликов', () => {
  it('get: не готов — undefined и ролик следующим в очереди; хранилище сломано — undefined, не бросает', async () => {
    const st = memoryVideoStore();
    await seed(st, ['ubi_logo', 'logo', 'end']);
    let open!: () => void;
    const gate = new Promise<void>(r => { open = r; });
    const log: string[] = [];
    const lib = createVideoLibrary({ store: st, transcoder: fakeTranscoder({ log, gate }) });
    await new Promise(r => setTimeout(r, 10));
    expect(await lib.get('end')).toBeUndefined();
    open();
    await lib.settled();
    expect(log).toEqual(['ubi_logo', 'end', 'logo']);
    expect(lib.canEncode).toBe(true);
    expect(await lib.ready('END')).toBe(true);
    expect(await lib.ready('josda')).toBe(false);
    const broken = createVideoLibrary({ store: { ...st, get: async () => { throw new Error('IDB'); } } });
    expect(await broken.get('end')).toBeUndefined();
    expect(await broken.ready('end')).toBe(false);
    expect(broken.canEncode).toBe(false);
  });

  it('ready: готов ли — без перестановки очереди (опрос страницы при открытии не обгоняет заставки старта)', async () => {
    const st = memoryVideoStore();
    await seed(st, ['ubi_logo', 'logo', 'intro', 'end']);
    let open!: () => void;
    const gate = new Promise<void>(r => { open = r; });
    const log: string[] = [];
    const lib = createVideoLibrary({ store: st, transcoder: fakeTranscoder({ log, gate }) });
    await new Promise(r => setTimeout(r, 10));
    for (const n of ['ubi_logo', 'logo', 'intro', 'end']) expect(await lib.ready(n)).toBe(false);
    open();
    await lib.settled();
    expect(log).toEqual(['ubi_logo', 'logo', 'intro', 'end']); // порядок показа, end не обогнал
    for (const n of ['ubi_logo', 'logo', 'intro', 'end']) expect(await lib.ready(n)).toBe(true);
  });

  it('забыть ролики посреди перекодирования: очередь остановлена, хранилище пусто, прерванный ролик не воскресает', async () => {
    const st = memoryVideoStore();
    await seed(st, ['ubi_logo', 'logo']);
    let open!: () => void;
    const gate = new Promise<void>(r => { open = r; });
    const lib = createVideoLibrary({ store: st, transcoder: fakeTranscoder({ gate }) });
    await new Promise(r => setTimeout(r, 10));
    expect(lib.progress().current?.name).toBe('ubi_logo');
    const f = lib.forget();
    open();
    await f;
    await lib.settled();
    expect(await st.list()).toEqual([]);
    expect(lib.progress()).toMatchObject({ total: 0 });
    // после «забыть» очередь снова работает
    await lib.importSources(findVideoSources([{ entries: files({ 'movie/logo.mpg': SYNTH }), origin: 'файлы' }]));
    await lib.settled();
    expect(await lib.get('logo')).toBeDefined();
  });

  it('локальный режим: недостающие исходники — с «дев-сервера» в очередь; есть — не тянутся; нет каталога — роликов нет', async () => {
    const st = memoryVideoStore(), got: string[] = [];
    const fake = (clips: { name: string; size: number }[], status = 200) => (async (u: string | URL | Request) => {
      const url = String(u);
      got.push(url);
      if (url.endsWith('manifest.json')) return new Response(JSON.stringify({ format: 1, clips }), { status });
      if (url.endsWith('missing.mpg')) return new Response('', { status: 404 });
      return new Response(SYNTH as Uint8Array<ArrayBuffer>);
    }) as typeof fetch;
    const clips = [{ name: 'intro', size: SYNTH.length }, { name: 'ubi_logo', size: SYNTH.length }, { name: 'start', size: 1 }];
    const lib = createVideoLibrary({ store: st, transcoder: fakeTranscoder(), server: { base: '/video/', fetch: fake(clips) } });
    await lib.settled();
    expect(got).toEqual(['/video/manifest.json', '/video/ubi_logo.mpg', '/video/intro.mpg']);
    expect((await st.get('intro'))).toMatchObject({ state: 'ready', origin: 'server' });
    got.length = 0;
    const again = createVideoLibrary({ store: st, transcoder: fakeTranscoder(), server: { base: '/video/', fetch: fake(clips) } });
    await again.settled();
    expect(got).toEqual(['/video/manifest.json']);
    // пустой манифест / 404 / сеть упала — роликов нет, без ошибки
    for (const f of [fake([]), fake(clips, 404), (async () => { throw new Error('сеть'); }) as typeof fetch]) {
      const e = memoryVideoStore();
      await createVideoLibrary({ store: e, transcoder: fakeTranscoder(), server: { base: '/video/', fetch: f } }).settled();
      expect(await e.list()).toEqual([]);
    }
    // ролик на сервере пропал — пропускается
    const e = memoryVideoStore();
    await createVideoLibrary({ store: e, transcoder: fakeTranscoder(), server: { base: '/video/', fetch: fake([{ name: 'end', size: 5 }]) } }).settled();
    expect((await e.list()).map(x => x.name)).toEqual(['end']);
    // нет кодировщика — сервер не трогается
    got.length = 0;
    await createVideoLibrary({ store: memoryVideoStore(), server: { base: '/video/', fetch: fake(clips) } }).settled();
    expect(got).toEqual([]);
  });

  it('заглушки шва: роликов нет; в памяти', async () => {
    expect(await noVideos.get('intro')).toBeUndefined();
    const b = new Blob(['w']);
    expect(await memoryVideoLibrary({ intro: b }).get('intro')).toBe(b);
  });

  it('место для библиотеки страницы: одно', async () => {
    expect(pageSlot()).toBeUndefined();
    const p = setPageSlot(Promise.resolve(null));
    expect(pageSlot()).toBe(p);
  });
});

// ---------------------------------------------------------------- дев-сервер

function call(h: ReturnType<typeof videoHandler>, url: string, range?: string): Promise<{ status: number; headers: Record<string, string>; body: Buffer }> {
  return new Promise(ok => {
    const chunks: Buffer[] = [], headers: Record<string, string> = {};
    const res = new Writable({ write(c, _e, cb) { chunks.push(Buffer.from(c)); cb(); } }) as unknown as ServerResponse & Writable;
    Object.assign(res, { statusCode: 200, setHeader: (k: string, v: string) => { headers[k.toLowerCase()] = String(v); } });
    const done = () => ok({ status: res.statusCode, headers, body: Buffer.concat(chunks) });
    const end = res.end.bind(res);
    (res as unknown as { end: (c?: unknown) => void }).end = (c?: unknown) => { if (c) chunks.push(Buffer.from(c as string)); end(); };
    res.on('finish', done);
    h({ url, headers: range ? { range } : {} } as IncomingMessage, res, () => undefined);
  });
}

describe('плагин дев-сервера: /video/', () => {
  it('манифест — нужные ролики, которые есть; исходник с Range; чужое — 404; нет каталога — пустой список', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'video61-'));
    try {
      writeFileSync(join(dir, 'intro.mpg'), SYNTH);
      writeFileSync(join(dir, 'start.mpg'), SYNTH);
      expect(servedVideos(dir)).toEqual({ format: 1, clips: [{ name: 'intro', size: SYNTH.length }] });
      expect(servedVideos(join(dir, 'нет'))).toEqual({ format: 1, clips: [] });
      expect(servedVideos('')).toEqual({ format: 1, clips: [] });
      const h = videoHandler(() => dir);
      const m = await call(h, '/manifest.json');
      expect(m.status).toBe(200);
      expect(JSON.parse(m.body.toString())).toEqual({ format: 1, clips: [{ name: 'intro', size: SYNTH.length }] });
      const f = await call(h, '/intro.mpg');
      expect([f.status, f.headers['content-type'], f.body.length]).toEqual([200, 'video/mpeg', SYNTH.length]);
      const r = await call(h, '/intro.mpg', 'bytes=10-19');
      expect([r.status, r.headers['content-range'], r.body.equals(Buffer.from(SYNTH.subarray(10, 20)))]).toEqual([206, `bytes 10-19/${SYNTH.length}`, true]);
      const t = await call(h, '/intro.mpg', 'bytes=-5');
      expect(t.body.equals(Buffer.from(SYNTH.subarray(SYNTH.length - 5)))).toBe(true);
      expect((await call(h, '/intro.mpg', `bytes=${SYNTH.length}-`)).status).toBe(416);
      expect((await call(h, '/start.mpg')).status).toBe(404);
      expect((await call(h, '/../secret.mpg')).status).toBe(404);
      const used: string[] = [];
      const fakeServer = { middlewares: { use: (u: string) => { used.push(u); } } };
      const pl = videoPlugin() as unknown as { configureServer(s: unknown): void; configurePreviewServer(s: unknown): void; generateBundle?: unknown };
      pl.configureServer(fakeServer); pl.configurePreviewServer(fakeServer);
      expect(used).toEqual([VIDEO_URL, VIDEO_URL]);
      expect(pl.generateBundle).toBeUndefined(); // в сборку ничего не кладёт
      const none = await call(videoHandler(() => join(dir, 'нет')), '/manifest.json');
      expect(JSON.parse(none.body.toString()).clips).toEqual([]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
