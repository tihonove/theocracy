// Плагины дев-сервера (только node): файлы игры /game/ (src/platform/node/vite-plugin.ts) и сохранения эталона /lab-work/
// (src/lab/node/work-plugin.ts) + клиент /lab-work/ (src/lab/work-url.ts). Обработчики зовутся напрямую, без сервера;
// fetch клиента подменён на тот же обработчик. Браузерный путь целиком — Playwright (tests/e2e/lab.spec.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gameFilesPlugin, GAME_URL } from '../src/platform/node/vite-plugin.ts';
import { gameDir } from '../src/platform/node/gamedir.ts';
import { parseManifest, SERVER_MANIFEST, sha256Hex } from '../src/platform/files.ts';
import { GAME_MANIFEST_FILE, parseGameManifest } from '../src/platform/upload.ts';
import { listedWorkFiles, workPlugin } from '../src/lab/node/work-plugin.ts';
import { fetchWorkFile, fetchWorkIndex, WORK_URL } from '../src/lab/work-url.ts';

type Handler = (req: { url?: string }, res: FakeRes, next?: () => void) => void;
class FakeRes {
  statusCode = 200; headers: Record<string, string> = {}; body: Uint8Array | string = '';
  setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v; }
  end(b: Uint8Array | string = '') { this.body = b; }
  text() { return typeof this.body === 'string' ? this.body : new TextDecoder().decode(this.body); }
}
/** Обработчики плагина по префиксу (configureServer / configurePreviewServer). */
function mount(hook: unknown): Map<string, Handler> {
  const m = new Map<string, Handler>();
  (hook as (s: unknown) => void)({ middlewares: { use: (p: string, h: Handler) => m.set(p, h) } });
  return m;
}
const call = (h: Handler, url: string) => { const r = new FakeRes(); h({ url }, r); return r; };

describe('плагин файлов игры (/game/)', () => {
  const p = gameFilesPlugin();
  const dev = mount(p.configureServer), prev = mount(p.configurePreviewServer);
  const game = dev.get(GAME_URL)!;

  it('дев и preview раздают /game/; дев — ещё /game-manifest.json', () => {
    expect([...dev.keys()].sort()).toEqual([GAME_URL, '/' + GAME_MANIFEST_FILE].sort());
    expect([...prev.keys()]).toEqual([GAME_URL]);
  });

  it('manifest.sha256 — только файлы, что есть на диске; файл отдаётся байт в байт; чужой путь — 404', async () => {
    const m = call(game, '/' + SERVER_MANIFEST);
    expect(m.headers['content-type']).toMatch(/text\/plain/);
    const entries = parseManifest(m.text());
    expect(entries.length).toBeGreaterThan(5000);
    const e = entries.find(x => x.path === 'data/campaign/init.dat')!;
    const r = call(game, '/' + e.path + '?x=1');
    expect(r.body).toEqual(readFileSync(join(gameDir(), e.path)));
    expect(await sha256Hex(r.body as Uint8Array)).toBe(e.sha256);
    const bad = call(game, '/../../etc/passwd');
    expect(bad.statusCode).toBe(404);
    expect(call(game, '').statusCode).toBe(404);
  });

  it('game-manifest.json («принеси свои») разбирается и попадает в сборку', async () => {
    const r = call(dev.get('/' + GAME_MANIFEST_FILE)!, '/');
    expect((await parseGameManifest(r.text())).required.size).toBeGreaterThan(550);
    const emitted: { fileName: string; source: string }[] = [];
    (p.generateBundle as (this: unknown) => void).call({ emitFile: (f: { fileName: string; source: string }) => emitted.push(f) });
    expect(emitted.map(f => f.fileName)).toEqual([GAME_MANIFEST_FILE]);
    expect(emitted[0].source).toBe(r.text());
  });
});

describe('плагин сохранений эталона (/lab-work/) и его клиент', () => {
  const p = workPlugin();
  const h = mount(p.configureServer).get(WORK_URL)!;
  expect(mount(p.configurePreviewServer).get(WORK_URL)).toBeDefined();
  const [path, file] = [...listedWorkFiles()][0];
  afterEach(() => { vi.unstubAllGlobals(); });

  it('index.json: каждый файл из описаний — ok', () => {
    const r = call(h, '/index.json');
    expect(r.headers['content-type']).toMatch(/json/);
    const idx = JSON.parse(r.text()) as Record<string, string>;
    expect(Object.keys(idx).length).toBe(listedWorkFiles().size);
    expect(Object.entries(idx).filter(([, v]) => v !== 'ok')).toEqual([]);
  });

  it('файл из описаний — байты; не из описаний и мимо files/ — 404 с причиной', () => {
    const r = call(h, '/files/' + path.split('/').map(encodeURIComponent).join('/'));
    expect(r.statusCode).toBe(200);
    expect((r.body as Uint8Array).length).toBeGreaterThan(0);
    const no = call(h, '/files/5-core/saves/нет.tsg');
    expect([no.statusCode, no.text()]).toEqual([404, expect.stringMatching(/не в описаниях/)]);
    expect(call(h, '/other').statusCode).toBe(404);
  });

  it('клиент: fetchWorkIndex/fetchWorkFile через обработчик; sha256 не тот, 404, не JSON, сбой сети — пусто/null', async () => {
    const fetchVia = (handler: Handler) => async (u: string) => {
      const r = call(handler, u.slice(u.indexOf(WORK_URL) + WORK_URL.length - 1));
      const body = typeof r.body === 'string' ? new TextEncoder().encode(r.body) : r.body;
      return new Response(body as Uint8Array<ArrayBuffer>, { status: r.statusCode, headers: r.headers });
    };
    vi.stubGlobal('fetch', fetchVia(h));
    expect(Object.keys(await fetchWorkIndex()).length).toBe(listedWorkFiles().size);
    const b = await fetchWorkFile(file);
    expect(b && await sha256Hex(b)).toBe(file.sha256);
    expect(await fetchWorkFile({ ...file, sha256: '0'.repeat(64) })).toBeNull();
    expect(await fetchWorkFile({ ...file, file: '5-core/saves/нет.tsg' })).toBeNull();
    vi.stubGlobal('fetch', async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    expect(await fetchWorkIndex()).toEqual({}); // статическая сборка: сервера /lab-work/ нет
    vi.stubGlobal('fetch', async () => { throw new TypeError('сеть'); });
    expect(await fetchWorkIndex()).toEqual({});
    expect(await fetchWorkFile(file)).toBeNull();
  });
});
