// Шов «источник файлов игры»: память, диск, сервер (поддельный fetch и настоящий дев-сервер Vite с плагином).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';
import {
  formatManifest, GameFileMissing, memoryFiles, normPath, parseManifest, serverFiles, sha256Hex, verifyAgainstManifest, type GameFiles,
} from '../src/platform/files.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { gameDir, manifestPath } from '../src/platform/node/gamedir.ts';
import { readSave } from '../src/core/index.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const manifest = () => parseManifest(readFileSync(manifestPath(), 'utf8'));

describe('манифест', () => {
  it('разбор формата sha256sum и обратно', () => {
    const t = `${'a'.repeat(64)}  data/x.txt\n${'b'.repeat(64)} *./data/y z.raw\r\nмусор\n`;
    const m = parseManifest(t);
    expect(m).toEqual([{ sha256: 'a'.repeat(64), path: 'data/x.txt' }, { sha256: 'b'.repeat(64), path: 'data/y z.raw' }]);
    expect(parseManifest(formatManifest(m))).toEqual(m);
  });
  it('манифест этапа 0: selap.txt и init.dat на месте', () => {
    const paths = manifest().map(e => e.path);
    expect(paths).toContain('data/selap.txt');
    expect(paths).toContain('data/campaign/init.dat');
  });
  it('normPath', () => { expect(normPath('.\\data\\a.raw')).toBe('data/a.raw'); expect(normPath('/data/a')).toBe('data/a'); });
  it('sha256Hex', async () => {
    expect(await sha256Hex(enc('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

async function contract(f: GameFiles, path: string, expected: Uint8Array) {
  expect(f.list()).toContain(path);
  expect(f.has(path)).toBe(true);
  expect(f.has('data/нет.txt')).toBe(false);
  expect([...await f.read(path)]).toEqual([...expected]);
  await expect(f.read('data/нет.txt')).rejects.toBeInstanceOf(GameFileMissing);
}

describe('память', () => {
  it('контракт', async () => {
    const f = memoryFiles({ './data/a.txt': enc('A'), 'data/b.txt': enc('B') });
    expect(f.list()).toEqual(['data/a.txt', 'data/b.txt']);
    await contract(f, 'data/a.txt', enc('A'));
  });
});

describe('диск (каталог эталона)', () => {
  const f = diskFiles();
  it('контракт + init.dat читается кодеком', async () => {
    await contract(f, 'data/selap.txt', new Uint8Array(readFileSync(`${gameDir()}/data/selap.txt`)));
    expect(readSave(await f.read('data/campaign/init.dat')).game.realm.provinces.items.length).toBe(44);
  });
  it('сверка с манифестом этапа 0 (выборка data/campaign, data/selap.txt)', async () => {
    const r = await verifyAgainstManifest(f, manifest(), p => p === 'data/selap.txt' || p.startsWith('data/campaign/'));
    expect(r.missing).toEqual([]);
    expect(r.mismatched).toEqual([]);
    expect(r.ok).toBeGreaterThan(1);
  });
  it('нет каталога — ошибка', () => { expect(() => diskFiles('/nonexistent-theocracy')).toThrow(/Нет каталога/); });
});

describe('сервер (поддельный fetch)', () => {
  const files: Record<string, Uint8Array> = { 'data/a b.txt': enc('AB'), 'data/c.txt': enc('C') };
  let sums = '';
  beforeAll(async () => {
    sums = formatManifest(await Promise.all(Object.entries(files).map(async ([path, b]) => ({ path, sha256: await sha256Hex(b) }))));
  });
  const fake = (over: Record<string, Uint8Array | null> = {}): typeof fetch => (async (url: string | URL | Request) => {
    const u = decodeURIComponent(String(url).replace('http://h/game/', ''));
    if (u === 'manifest.sha256') return new Response(sums);
    const b = u in over ? over[u] : files[u];
    return b ? new Response(b as Uint8Array<ArrayBuffer>) : new Response('нет', { status: 404 });
  }) as typeof fetch;

  it('контракт, проверка sha256', async () => {
    const f = await serverFiles({ base: 'http://h/game', fetch: fake(), verify: true });
    await contract(f, 'data/a b.txt', enc('AB'));
    expect(f.origin).toMatch(/server/);
  });
  it('подмена файла ловится при verify', async () => {
    const f = await serverFiles({ base: 'http://h/game/', fetch: fake({ 'data/c.txt': enc('X') }), verify: true });
    await expect(f.read('data/c.txt')).rejects.toThrow(/sha256/);
  });
  it('файл в манифесте, но сервер отдал 404', async () => {
    const f = await serverFiles({ base: 'http://h/game/', fetch: fake({ 'data/c.txt': null }) });
    await expect(f.read('data/c.txt')).rejects.toThrow(/HTTP 404/);
  });
  it('нет манифеста', async () => {
    const f404 = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    await expect(serverFiles({ base: 'http://h/game/', fetch: f404 })).rejects.toThrow(/No game file list/);
  });
});

describe('сервер: дев-сервер Vite с плагином файлов игры', () => {
  let server: ViteDevServer;
  let base = '';
  beforeAll(async () => {
    server = await createServer({ configFile: new URL('../vite.config.ts', import.meta.url).pathname, server: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
    await server.listen();
    const a = server.httpServer!.address();
    base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}/game/`;
  });
  afterAll(async () => { await server?.close(); });

  it('манифест — только файлы, что есть в каталоге игры; файлы читаются и сходятся по sha256', async () => {
    const f = await serverFiles({ base, verify: true });
    expect(f.list().length).toBeGreaterThan(7000);
    expect(f.list()).not.toContain('Setup.exe'); // в манифесте этапа 0 есть, в каталоге игры нет
    expect(f.list()).toContain('data/selap.txt');
    const init = await f.read('data/campaign/init.dat');
    expect(readSave(init).game.tribes[0].jewel).toBe(450);
    const r404 = await fetch(base + 'data%2F..%2F..%2Fmvos.cfg'); // путь вне манифеста — 404
    expect(r404.status).toBe(404);
  });
});
