// «Принеси свои файлы»: манифест сборки, поиск корня, регистр, сверка sha256, отчёт, хранилище, openGameFiles.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { sha256Hex } from '../src/platform/files.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { buildGameManifest, requiredPaths } from '../src/platform/node/game-manifest.ts';
import { gameFilesMode, openGameFiles, userFiles } from '../src/platform/open.ts';
import { memoryStore } from '../src/platform/store.ts';
import {
  emptyReport, entriesFromFiles, entriesFromZip, findRoot, GAME_MANIFEST_FILE, importUpload, parseGameManifest,
  type GameManifestJson, type UploadEntry,
} from '../src/platform/upload.ts';
import { makeZip } from './lib/zip-write.ts';
import { readSave } from '../src/core/index.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const FILES: Record<string, string> = {
  'data/campaign/init.dat': 'INIT', 'data/selap.txt': 'SELAP', 'data/8/Map.raw': 'MAP', 'data/extra/a.raw': 'A', 'data/extra/b.raw': 'B',
};
const REQUIRED = new Set(['data/campaign/init.dat', 'data/selap.txt', 'data/8/Map.raw']);

async function manifestJson(): Promise<string> {
  const files: GameManifestJson['files'] = [];
  for (const [p, s] of Object.entries(FILES)) files.push([p, await sha256Hex(enc(s)), REQUIRED.has(p) ? 1 : 0]);
  return JSON.stringify({ format: 1, source: 'тест', files } satisfies GameManifestJson);
}
const entry = (path: string, s: string): UploadEntry => ({ path, read: async () => enc(s) });

describe('манифест сборки', () => {
  it('разбор; версия = sha256 текста; пути, различающиеся регистром, — ошибка; чужой формат — ошибка', async () => {
    const t = await manifestJson();
    const m = await parseGameManifest(t);
    expect(m.entries.length).toBe(5);
    expect([...m.required].sort()).toEqual([...REQUIRED].sort());
    expect(m.byLower.get('data/8/map.raw')).toBe('data/8/Map.raw');
    expect(m.id).toBe(await sha256Hex(enc(t)));
    await expect(parseGameManifest(JSON.stringify({ format: 1, source: '', files: [['data/A', 'x', 0], ['data/a', 'y', 0]] }))).rejects.toThrow(/регистром/);
    await expect(parseGameManifest('{"format":2}')).rejects.toThrow(/формат/);
  });

  it('настоящий манифест: data/ из этапа 0, обязательные Prophecy + 22 файла Д-15 — все есть в манифесте', async () => {
    const j = buildGameManifest();
    const m = await parseGameManifest(JSON.stringify(j));
    expect(m.entries.length).toBe(7193);
    expect(m.entries.every(e => e.path.startsWith('data/'))).toBe(true);
    const req = requiredPaths();
    const notInManifest = [...req].filter(p => !m.sums.has(p));
    expect(notInManifest).toEqual([]); // всё, что Prophecy открывает на чтение в data/, есть в манифесте установки
    expect(m.required.size).toBe(req.size);
    expect(m.required.has('data/campaign/init.dat')).toBe(true);
    expect(m.required.has('data/selap.txt')).toBe(true);
    expect(m.required.has('data/realm/trade/pricea.raw')).toBe(true); // Д-15
    expect(m.required.size).toBeGreaterThan(550);
    // для отчёта: размер манифеста в сборке
    expect(JSON.stringify(j).length).toBeLessThan(1_000_000);
  });
});

describe('поиск корня игры', () => {
  let m: Awaited<ReturnType<typeof parseGameManifest>>;
  beforeAll(async () => { m = await parseGameManifest(await manifestJson()); });
  it('корень на любой глубине, регистр не важен; голосование — больше совпадений, при равенстве короче', () => {
    expect(findRoot(['data/selap.txt'], m)).toBe('');
    expect(findRoot(['Games/Theocracy/DATA/Campaign/Init.dat', 'Games/Theocracy/ReadMe.txt'], m)).toBe('Games/Theocracy');
    expect(findRoot(['x/data/selap.txt', 'y/z/data/selap.txt', 'y/z/data/8/map.raw'], m)).toBe('y/z');
    expect(findRoot(['b/data/selap.txt', 'a/data/selap.txt'], m)).toBe('b');
    expect(findRoot(['readme.txt'], m)).toBeNull();
  });
});

describe('загрузка и сверка', () => {
  it('папка с вложенным корнем и другим регистром: всё совпало; лишнее проигнорировано; файлы — из хранилища', async () => {
    const m = await parseGameManifest(await manifestJson());
    const store = memoryStore();
    const u = await userFiles(m, store);
    expect((await u.report()).complete).toBe(false);
    await expect(u.open()).rejects.toThrow(/не загружены/);
    const steps: number[] = [];
    const r = await u.add([
      ...Object.entries(FILES).map(([p, s]) => entry('Мои игры/Theocracy/' + p.toUpperCase(), s)),
      entry('Мои игры/Theocracy/Setup.exe', 'EXE'), entry('Мои игры/desktop.ini', 'x'),
    ], p => steps.push(p.done));
    expect(r.root).toBe('Мои игры/Theocracy');
    expect(r).toMatchObject({ uploaded: 7, matched: 5, caseFixed: 5, ignored: 2, errors: [], complete: true });
    expect(r.required).toEqual({ total: 3, ok: 3, missing: [], mismatched: [] });
    expect(r.other).toEqual({ total: 2, ok: 2, missing: [], mismatched: [] });
    expect(steps.at(-1)).toBe(5);
    const f = await u.open();
    expect(f.list()).toEqual(Object.keys(FILES).sort());
    expect(new TextDecoder().decode(await f.read('data/8/Map.raw'))).toBe('MAP');
    expect(f.has('data/8/map.raw')).toBe(false); // GameFiles — в написании манифеста
    await expect(f.read('data/нет')).rejects.toThrow(/Нет файла игры/);
    expect(f.origin).toMatch(/загруженные пользователем/);
  });

  it('неполный набор и подмена: отчёт честно говорит, чего нет и что отличается; вторая загрузка дополняет', async () => {
    const m = await parseGameManifest(await manifestJson());
    const store = memoryStore();
    const u = await userFiles(m, store);
    const r1 = await u.add([entry('data/campaign/init.dat', 'INIT'), entry('data/selap.txt', 'ПОДМЕНА'), entry('data/extra/a.raw', 'A')]);
    expect(r1.complete).toBe(false);
    expect(r1.required).toEqual({ total: 3, ok: 1, missing: ['data/8/Map.raw'], mismatched: ['data/selap.txt'] });
    expect(r1.other).toEqual({ total: 2, ok: 1, missing: ['data/extra/b.raw'], mismatched: [] });
    // повторный заход: отчёт по хранилищу
    const again = await u.report();
    expect(again.required).toEqual(r1.required);
    expect(again.uploaded).toBe(0);
    const r2 = await u.add([entry('x/data/8/MAP.RAW', 'MAP'), entry('x/data/selap.txt', 'SELAP')]);
    expect(r2.complete).toBe(true);
    expect(r2.other.missing).toEqual(['data/extra/b.raw']);
  });

  it('этап 59, мягкая сверка: все обязательные есть, один — другая версия → complete (игра стартует), не exact, differs; ready', async () => {
    const text = await manifestJson();
    const m = await parseGameManifest(text);
    const store = memoryStore();
    const r = await importUpload([entry('G/DATA/campaign/init.dat', 'INIT'), entry('G/data/selap.txt', 'ДРУГАЯ ВЕРСИЯ'), entry('G/data/8/map.raw', 'MAP'),
      entry('G/data/extra/a.raw', 'не тот')], m, store, undefined, { origin: 'zip (g.zip)' });
    expect(r).toMatchObject({ complete: true, exact: false, differs: ['data/selap.txt', 'data/extra/a.raw'], origin: 'zip (g.zip)' });
    expect(r.required).toEqual({ total: 3, ok: 2, missing: [], mismatched: ['data/selap.txt'] });
    const meta = (await store.getMeta())!;
    expect(meta.sizes).toEqual({ 'data/campaign/init.dat': 4, 'data/selap.txt': enc('ДРУГАЯ ВЕРСИЯ').length, 'data/8/Map.raw': 3, 'data/extra/a.raw': enc('не тот').length });
    expect(emptyReport(m, meta)).toMatchObject({ complete: true, exact: false, origin: 'zip (g.zip)' });
    const fake = (async () => new Response(text)) as unknown as typeof fetch;
    const o = await openGameFiles({ mode: 'user', manifestUrl: 'http://h/m', store, fetch: fake });
    expect(o.kind).toBe('ready');
    if (o.kind === 'ready') expect(new TextDecoder().decode(await o.files.read('data/selap.txt'))).toBe('ДРУГАЯ ВЕРСИЯ');
    // всё совпало — exact
    const r2 = await importUpload([entry('data/selap.txt', 'SELAP'), entry('data/extra/a.raw', 'A')], m, store);
    expect(r2).toMatchObject({ complete: true, exact: true, differs: [] });
  });

  it('ошибка чтения файла — в отчёт, остальное принимается', async () => {
    const m = await parseGameManifest(await manifestJson());
    const r = await importUpload([entry('data/selap.txt', 'SELAP'), { path: 'data/campaign/init.dat', read: async () => { throw new Error('битый'); } }],
      m, memoryStore());
    expect(r.errors).toEqual(['data/campaign/init.dat: битый']);
    expect(r.required.missing).toContain('data/campaign/init.dat');
    expect(r.required.ok).toBe(1);
  });

  it('корень не найден — всё лишнее', async () => {
    const m = await parseGameManifest(await manifestJson());
    const r = await importUpload([entry('readme.txt', 'x')], m, memoryStore());
    expect(r).toMatchObject({ root: null, matched: 0, ignored: 1, complete: false });
  });

  it('другая версия манифеста — хранилище очищается', async () => {
    const m = await parseGameManifest(await manifestJson());
    const store = memoryStore();
    await importUpload([entry('data/selap.txt', 'SELAP')], m, store);
    const j = JSON.parse(await manifestJson()) as GameManifestJson;
    j.source = 'другая';
    const m2 = await parseGameManifest(JSON.stringify(j));
    expect(emptyReport(m2, await store.getMeta()).required.ok).toBe(0);
    const r = await importUpload([entry('data/campaign/init.dat', 'INIT')], m2, store);
    expect(r.required.ok).toBe(1);
    expect(await store.get('data/selap.txt')).toBeUndefined();
  });

  it('zip: из File (как <input>), корень внутри архива, регистр; zip раскрывается в путь «архив/…»', async () => {
    const m = await parseGameManifest(await manifestJson());
    const z = makeZip([
      { path: 'Theocracy/Data/Campaign/init.dat', data: enc('INIT') },
      { path: 'Theocracy/data/SELAP.TXT', data: enc('SELAP'), method: 0 },
      { path: 'Theocracy/readme.txt', data: enc('r') },
    ]);
    const file = new File([z as Uint8Array<ArrayBuffer>], 'game.zip');
    const zips: string[] = [];
    const es = await entriesFromFiles([file, new File([enc('MAP')], 'Map.raw')], n => zips.push(n));
    expect(zips).toEqual(['game.zip']);
    expect(es.map(e => e.path)).toEqual(['game.zip/Theocracy/Data/Campaign/init.dat', 'game.zip/Theocracy/data/SELAP.TXT', 'game.zip/Theocracy/readme.txt', 'Map.raw']);
    const r = await importUpload(es, m, memoryStore());
    expect(r.root).toBe('game.zip/Theocracy');
    expect(r.required).toEqual({ total: 3, ok: 2, missing: ['data/8/Map.raw'], mismatched: [] });
    expect((await entriesFromZip(new Blob([z as Uint8Array<ArrayBuffer>]))).length).toBe(3);
  });

  it('папка из <input webkitdirectory>: путь из webkitRelativePath', async () => {
    const f = new File([enc('SELAP')], 'selap.txt');
    Object.defineProperty(f, 'webkitRelativePath', { value: 'Theo/data/selap.txt' });
    const [e] = await entriesFromFiles([f]);
    expect(e.path).toBe('Theo/data/selap.txt');
    expect(new TextDecoder().decode(await e.read())).toBe('SELAP');
  });
});

describe('openGameFiles', () => {
  it('режим по настройке', () => {
    expect(gameFilesMode(undefined)).toBe('server');
    expect(gameFilesMode('')).toBe('server');
    expect(gameFilesMode('server')).toBe('server');
    expect(gameFilesMode('user')).toBe('user');
    expect(() => gameFilesMode('usr')).toThrow(/server или user/);
  });

  // этап 59: согласие на неполный набор действует только с allowPartial (лаборатория); странице игры без обязательных — need-upload
  it('user: нет файлов → need-upload; загрузили неполный → need-upload; согласились → ready (только allowPartial); забыли → need-upload', async () => {
    const text = await manifestJson();
    const fake = (async () => new Response(text)) as unknown as typeof fetch;
    const store = memoryStore();
    const cfg = { mode: 'user' as const, manifestUrl: 'http://h/' + GAME_MANIFEST_FILE, store, fetch: fake };
    const o1 = await openGameFiles(cfg);
    expect(o1.kind).toBe('need-upload');
    if (o1.kind !== 'need-upload') return;
    expect(o1.report.required.missing.length).toBe(3);
    await o1.user.add([entry('data/selap.txt', 'SELAP')]);
    expect((await openGameFiles(cfg)).kind).toBe('need-upload');
    const f = await o1.user.open(true);
    expect(f.list()).toEqual(['data/selap.txt']);
    expect((await openGameFiles(cfg)).kind).toBe('need-upload'); // страница игры: без обязательных не стартует
    const o3 = await openGameFiles({ ...cfg, allowPartial: true });
    expect(o3.kind).toBe('ready');
    await o1.user.forget();
    expect((await openGameFiles(cfg)).kind).toBe('need-upload');
    const f404 = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    await expect(openGameFiles({ ...cfg, fetch: f404 })).rejects.toThrow(/Нет манифеста/);
  });

  it('server: тот же serverFiles', async () => {
    const sha = await sha256Hex(enc('S'));
    const fake = (async (u: string) => new Response(String(u).endsWith('manifest.sha256') ? `${sha}  data/selap.txt\n` : 'S')) as unknown as typeof fetch;
    const o = await openGameFiles({ mode: 'server', base: 'http://h/game/', fetch: fake, verify: true });
    expect(o.kind).toBe('ready');
    if (o.kind === 'ready') expect(new TextDecoder().decode(await o.files.read('data/selap.txt'))).toBe('S');
  });
});

describe('user против дев-сервера Vite: манифест сборки + файлы игры с диска → init.dat', () => {
  let server: ViteDevServer;
  let base = '';
  beforeAll(async () => {
    server = await createServer({ configFile: new URL('../vite.config.ts', import.meta.url).pathname, server: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
    await server.listen();
    const a = server.httpServer!.address();
    base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}/`;
  });
  afterAll(async () => { await server?.close(); });

  it('все обязательные файлы из каталога игры (под чужим корнем) → complete → ready; init.dat читается ядром', async () => {
    const disk = diskFiles();
    const store = memoryStore();
    const cfg = { mode: 'user' as const, manifestUrl: base + GAME_MANIFEST_FILE, store };
    const o = await openGameFiles(cfg);
    if (o.kind !== 'need-upload') throw new Error('ожидался need-upload');
    const req = [...o.user.manifest.required];
    const r = await o.user.add(req.map(p => ({ path: 'C:/Games/THEOCRACY/' + p, read: () => disk.read(p) })));
    expect(r.required.missing).toEqual([]);
    expect(r.required.mismatched).toEqual([]);
    expect(r.complete).toBe(true);
    expect(r.other.ok).toBe(0);
    const o2 = await openGameFiles(cfg);
    if (o2.kind !== 'ready') throw new Error('ожидался ready');
    expect(readSave(await o2.files.read('data/campaign/init.dat')).game.tribes[0].jewel).toBe(450);
  });
});
