// Этап 97: ролики уроков туториала в необязательном наборе «ролики» этапа 61 — манифест, имя по пути, импорт с диска (CD2
// movie/tutorial/), порядок перекодирования (после роликов Prophecy; урок, на который нажали Start, — следующим), запись набора,
// раздача дев-сервером, место экрана ролика с полосой субтитров. Файлов игры не нужно (диск — синтетический).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Writable } from 'node:stream';
import { ALL_VIDEO_CLIPS, clipSpec, orderOf, TUTORIAL_CLIPS, VIDEO_CLIPS, VIDEO_MANIFEST_ID, videoNameOf, videoPathOf } from '../src/platform/video/manifest.ts';
import { findVideoSources, videoCopyLine, videoFoundText } from '../src/platform/video/import.ts';
import { createVideoLibrary } from '../src/platform/video/library-core.ts';
import { memoryVideoStore } from '../src/platform/video/store.ts';
import type { Transcoder } from '../src/platform/video/queue.ts';
import { memorySetIndex, setRegistry, VIDEO_SET_ID } from '../src/platform/sets.ts';
import { sourceEntriesFromFiles } from '../src/platform/source.ts';
import { servedVideos, videoHandler } from '../src/platform/node/video-plugin.ts';
import { classicVideoRect, movieScreenRects, VideoCues } from '../src/app/video-cues.ts';
import { SUBTITLE_RECT } from '../src/view/tutorial/subtitles.ts';

const here = dirname(fileURLToPath(import.meta.url));
const SYNTH = new Uint8Array(readFileSync(join(here, 'platform/video/fixtures/synth.mpg')));
const blobOf = (b: Uint8Array) => new Blob([b as Uint8Array<ArrayBuffer>]);
const files = (fs: Record<string, Uint8Array>) => sourceEntriesFromFiles(Object.entries(fs).map(([name, b]) => ({ name, blob: blobOf(b) })));
function fakeTranscoder(log: string[], gate?: Promise<void>): Transcoder {
  return async job => {
    log.push(job.name);
    if (gate) await gate;
    return { webm: new Blob([`webm:${job.name}`], { type: 'video/webm' }), durationMs: 1000, width: 352, height: 240, codec: 'vp8' }; // число: размер роликов уроков
  };
}

describe('манифест: уроки туториала', () => {
  it('7 роликов movie/tutorial/tutorialN.mpg, 126 МБ; после роликов Prophecy; копия — stages/97-tutorial/out', () => {
    expect(TUTORIAL_CLIPS.map(c => c.name)).toEqual(['tutorial1', 'tutorial2', 'tutorial3', 'tutorial4', 'tutorial5', 'tutorial6', 'tutorial7']);
    expect(TUTORIAL_CLIPS.reduce((a, c) => a + c.size, 0)).toBe(129_581_084); // число: сумма размеров (research.md §1: 126 МБ)
    expect(ALL_VIDEO_CLIPS).toEqual([...VIDEO_CLIPS, ...TUTORIAL_CLIPS]);
    expect(orderOf('tutorial1')).toBe(VIDEO_CLIPS.length);
    expect(Math.min(...TUTORIAL_CLIPS.map(c => orderOf(c.name)))).toBeGreaterThan(Math.max(...VIDEO_CLIPS.map(c => orderOf(c.name))));
    expect(clipSpec('TUTORIAL3')?.seconds).toBe(301.292); // число: самый длинный урок
    const out = JSON.parse(readFileSync(resolve(here, '../../stages/97-tutorial/out/video-tutorial-manifest.json'), 'utf8')) as { id: string; clips: { name: string; size: number; sha256: string; seconds: number; path: string }[] };
    expect(out.id).toBe(VIDEO_MANIFEST_ID);
    expect(out.clips.map(({ path, ...c }) => { expect(path).toBe(videoPathOf(c.name)); return c; })).toEqual(TUTORIAL_CLIPS);
    const dir = process.env.VIDEO_DIR ?? join(homedir(), 'workspace/theocracy/raw/video');
    const f = join(dir, 'tutorial/tutorial1.mpg');
    if (existsSync(f)) expect(createHash('sha256').update(readFileSync(f)).digest('hex')).toBe(TUTORIAL_CLIPS[0]!.sha256); // самый маленький — быстро
  });

  it('имя по пути: уроки — только в movie/tutorial/, ролики Prophecy — только прямо в movie/', () => {
    expect(videoNameOf('movie/tutorial/tutorial1.mpg')).toBe('tutorial1');
    expect(videoNameOf('THEOCRACY_DISC2.iso/MOVIE/TUTORIAL/TUTORIAL7.MPG')).toBe('tutorial7');
    expect(videoNameOf('Theo\\movie\\tutorial\\Tutorial2.mpg')).toBe('tutorial2');
    expect(videoNameOf('movie/tutorial1.mpg')).toBeUndefined();
    expect(videoNameOf('movie/tutorial/intro.mpg')).toBeUndefined();
    expect(videoNameOf('movie/tutorial/tutorial8.mpg')).toBeUndefined();
    expect(videoNameOf('movie/tutorial/readme.txt')).toBeUndefined();
    expect(videoNameOf('movie/intro.mpg')).toBe('intro');
    expect([videoPathOf('tutorial4'), videoPathOf('end')]).toEqual(['movie/tutorial/tutorial4.mpg', 'movie/end.mpg']);
  });
});

describe('импорт и очередь', () => {
  const disc = { 'movie/intro.mpg': SYNTH, 'movie/end.mpg': SYNTH, 'movie/tutorial/tutorial3.mpg': SYNTH, 'movie/tutorial/tutorial1.mpg': SYNTH, 'movie/tutorial/readme.txt': SYNTH };

  it('найдены и уроки — в конце порядка; строка «найдено … ; уроков туториала: …»', () => {
    const s = findVideoSources([{ entries: files(disc), origin: 'файлы' }]);
    expect(s.map(v => v.name)).toEqual(['intro', 'end', 'tutorial1', 'tutorial3']);
    expect(s[3]!.path).toBe('movie/tutorial/tutorial3.mpg');
    expect(videoFoundText(s)).toBe('2 of 10 found; tutorial lessons: 2 of 7');
    expect(videoFoundText(s.slice(0, 2))).toBe('2 of 10 found');
    expect(videoCopyLine({ copied: ['intro'], kept: [], same: ['intro'], errors: [] }, s)).toBe('movies: 2 of 10 found; tutorial lessons: 2 of 7; 1 copied — being converted in the background, no need to wait');
  });

  it('перекодирование: сначала Prophecy, потом уроки; get неготового урока ставит его следующим; набор полон — когда готовы все 17', async () => {
    const log: string[] = [];
    let open!: () => void;
    const gate = new Promise<void>(r => { open = r; });
    const store = memoryVideoStore(), sets = setRegistry(memorySetIndex(), {});
    const lib = createVideoLibrary({ store, transcoder: fakeTranscoder(log, gate), sets });
    const s = findVideoSources([{ entries: files(disc), origin: 'файлы' }]);
    await lib.importSources(s);
    expect(await lib.get('tutorial3')).toBeUndefined(); // ещё не готов — просится следующим
    open();
    await lib.settled();
    expect(log[0]).toBe('intro'); // первый взят до просьбы
    expect(log.slice(1)).toEqual(['tutorial3', 'end', 'tutorial1']);
    expect(await (await lib.get('tutorial3'))!.text()).toBe('webm:tutorial3');
    expect(await sets.get(VIDEO_SET_ID)).toMatchObject({ files: 4, ready: 4, complete: false, match: { missing: ALL_VIDEO_CLIPS.length - 4 } });
  });

  it('без уроков — набор считается по 10 роликам Prophecy (как до этапа)', async () => {
    const store = memoryVideoStore(), sets = setRegistry(memorySetIndex(), {});
    const lib = createVideoLibrary({ store, transcoder: fakeTranscoder([]), sets });
    await lib.importSources(findVideoSources([{ entries: files({ 'movie/intro.mpg': SYNTH }), origin: 'файлы' }]));
    await lib.settled();
    expect(await sets.get(VIDEO_SET_ID)).toMatchObject({ files: 1, match: { missing: VIDEO_CLIPS.length - 1 } });
  });

  it('локальный режим: исходник урока с дев-сервера ложится по пути movie/tutorial/', async () => {
    const store = memoryVideoStore();
    const fetch = (async (u: string) => u.endsWith('manifest.json')
      ? new Response(JSON.stringify({ format: 1, clips: [{ name: 'tutorial6', size: SYNTH.length }] }))
      : u.endsWith('/tutorial6.mpg') ? new Response(blobOf(SYNTH)) : new Response('', { status: 404 })) as typeof globalThis.fetch;
    const lib = createVideoLibrary({ store, transcoder: fakeTranscoder([]), server: { base: '/video/', fetch } });
    await lib.settled();
    expect(await store.get('tutorial6')).toMatchObject({ state: 'ready' });
  });
});

function call(h: ReturnType<typeof videoHandler>, url: string): Promise<{ status: number; body: Buffer }> {
  return new Promise(ok => {
    const chunks: Buffer[] = [];
    const res = new Writable({ write(c, _e, cb) { chunks.push(Buffer.from(c)); cb(); } }) as unknown as ServerResponse & Writable;
    Object.assign(res, { statusCode: 200, setHeader: () => undefined });
    const end = res.end.bind(res);
    (res as unknown as { end: (c?: unknown) => void }).end = (c?: unknown) => { if (c) chunks.push(Buffer.from(c as string)); end(); };
    res.on('finish', () => ok({ status: res.statusCode, body: Buffer.concat(chunks) }));
    h({ url, headers: {} } as IncomingMessage, res, () => undefined);
  });
}

describe('дев-сервер: уроки из tutorial/ каталога роликов', () => {
  it('манифест и исходник урока; урок в корне каталога — не он', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'video97-'));
    try {
      mkdirSync(join(dir, 'tutorial'));
      writeFileSync(join(dir, 'intro.mpg'), SYNTH);
      writeFileSync(join(dir, 'tutorial/tutorial2.mpg'), SYNTH);
      writeFileSync(join(dir, 'tutorial5.mpg'), SYNTH);
      expect(servedVideos(dir).clips).toEqual([{ name: 'intro', size: SYNTH.length }, { name: 'tutorial2', size: SYNTH.length }]);
      const h = videoHandler(() => dir);
      const f = await call(h, '/tutorial2.mpg');
      expect([f.status, f.body.length]).toEqual([200, SYNTH.length]);
      expect((await call(h, '/tutorial5.mpg')).status).toBe(404);
      expect((await call(h, '/tutorial/tutorial2.mpg')).status).toBe(404);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('экран ролика урока: место ролика и полосы субтитров', () => {
  it('классика: экран 640×480 1:1 в пикселях кадра — ролик там же, где у роликов Prophecy; полоса — (80, 480) кадра', () => {
    const frame = { x: 10, y: 20, w: 1600, h: 1200 }; // число: кадр 800×600, растянутый страницей вдвое
    const m = movieScreenRects('classic', frame, 352, 240, SUBTITLE_RECT); // число: ролик урока 352×240
    expect(m.video).toEqual(classicVideoRect(frame, 352, 240)); // число: то же
    expect(m.strip).toEqual({ x: 10 + 80 * 2, y: 20 + 480 * 2, w: 640 * 2, h: 60 * 2 }); // число: (80, 60) + (0, 420) — ×2
  });
  it('веб: весь экран ролика вписан в окно, ролик — в своей доле (144, 120)–(495, 359) экрана', () => {
    const m = movieScreenRects('web', { x: 0, y: 0, w: 1920, h: 1080 }, 352, 240, SUBTITLE_RECT); // число: окно 16:9
    const s = 1080 / 480; // число: упирается в высоту
    expect(m.video).toEqual({ x: (1920 - 640 * s) / 2 + 144 * s, y: 120 * s, w: 352 * s, h: 240 * s }); // число: место ролика на экране 640×480
    expect(m.strip).toEqual({ x: (1920 - 640 * s) / 2, y: 420 * s, w: 640 * s, h: 60 * s }); // число: полоса
  });
  it('VideoCues.want: урок не готов — просьба библиотеке; has не задан — не зовётся', () => {
    const c = new VideoCues(), asked: string[] = [];
    expect(c.want).toBeNull();
    c.want = n => asked.push(n);
    c.want('tutorial4');
    expect(asked).toEqual(['tutorial4']);
  });
});
