// Этап 56: локальная копия файлов «с сервера» (src/platform/cache.ts) — на memoryCacheStore и подставном fetch.
// Повторное чтение без сети; сменился sha в манифесте — качается только этот файл; битая запись — докачка; отказ записи
// (квота) — чтение с сети без исключения; сброс; музыка — так же.
import { describe, expect, it } from 'vitest';
import { formatManifest, serverFiles, sha256Hex } from '../src/platform/files.ts';
import { LocalCopy, localCopyLine, memoryCacheStore, type CacheStore } from '../src/platform/cache.ts';
import { serverMusic, type MusicManifestJson } from '../src/platform/music.ts';
import { openGameFiles } from '../src/platform/open.ts';
import { openMusic } from '../src/platform/music-open.ts';

const enc = (s: string) => new TextEncoder().encode(s);

/** Подставной сервер: файлы по пути, журнал запросов (путь без базы). */
async function fakeServer(init: Record<string, string>) {
  const files = new Map(Object.entries(init).map(([k, v]) => [k, enc(v)]));
  const log: string[] = [];
  const opts: (RequestInit | undefined)[] = [];
  let sums: Record<string, string> = {};
  const remanifest = async () => { sums = Object.fromEntries(await Promise.all([...files].map(async ([k, v]) => [k, await sha256Hex(v)] as const))); };
  await remanifest();
  const fetch = (async (url: string | URL | Request, o?: RequestInit) => {
    const u = decodeURIComponent(String(url).replace('http://h/game/', ''));
    log.push(u); opts.push(o);
    if (u === 'manifest.sha256') return new Response(formatManifest(Object.entries(sums).map(([path, sha256]) => ({ path, sha256 }))));
    const b = files.get(u);
    return b ? new Response(b as Uint8Array<ArrayBuffer>) : new Response('нет', { status: 404 });
  }) as typeof globalThis.fetch;
  return { files, log, opts, fetch, sums: () => sums, remanifest,
    /** Подменить файл на сервере (манифест пересчитан). */
    async change(p: string, v: string) { files.set(p, enc(v)); await remanifest(); },
    bodies: () => log.filter(u => u !== 'manifest.sha256') };
}

async function start(srv: Awaited<ReturnType<typeof fakeServer>>, store: CacheStore) {
  const cache = await LocalCopy.open(store);
  const files = await serverFiles({ base: 'http://h/game/', fetch: srv.fetch, cache });
  return { cache, files };
}
const readAll = async (f: { list(): readonly string[]; read(p: string): Promise<Uint8Array> }) =>
  Object.fromEntries(await Promise.all(f.list().map(async p => [p, new TextDecoder().decode(await f.read(p))] as const)));

describe('локальная копия файлов игры', () => {
  it('первый старт качает и кладёт; повторный — 0 тел по сети, только манифест (no-cache)', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A', 'data/b.pic': 'BB', 'data/c.sdb': 'CCC' });
    const store = memoryCacheStore();
    const s1 = await start(srv, store);
    expect(await readAll(s1.files)).toEqual({ 'data/a.txt': 'A', 'data/b.pic': 'BB', 'data/c.sdb': 'CCC' });
    await s1.cache.flush();
    expect(srv.bodies().sort()).toEqual(['data/a.txt', 'data/b.pic', 'data/c.sdb']);
    expect(s1.cache.stats()).toMatchObject({ files: 3, tracks: 0, bytes: 6, off: null, misses: 3, hits: 0 });
    expect(srv.opts[0]).toEqual({ cache: 'no-cache' }); // манифест — мимо HTTP-кэша

    srv.log.length = 0;
    const s2 = await start(srv, store); // «перезапуск вкладки»: новое оглавление из того же хранилища
    expect(await readAll(s2.files)).toEqual({ 'data/a.txt': 'A', 'data/b.pic': 'BB', 'data/c.sdb': 'CCC' });
    expect(srv.log).toEqual(['manifest.sha256']);
    expect(s2.cache.stats()).toMatchObject({ hits: 3, misses: 0 });
    // и в той же вкладке повторное чтение — тоже без сети
    await s2.files.read('data/a.txt');
    expect(srv.bodies()).toEqual([]);
  });

  it('сменился sha в манифесте — перекачивается только этот файл; старая запись заменяется', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A', 'data/b.pic': 'BB' });
    const store = memoryCacheStore();
    const s1 = await start(srv, store);
    await readAll(s1.files); await s1.cache.flush();
    await srv.change('data/b.pic', 'NEW');
    srv.log.length = 0;
    const s2 = await start(srv, store);
    expect(await readAll(s2.files)).toEqual({ 'data/a.txt': 'A', 'data/b.pic': 'NEW' });
    expect(srv.bodies()).toEqual(['data/b.pic']);
    await s2.cache.flush();
    expect(store.idx.get('http://h/game/data/b.pic')).toEqual({ sha256: srv.sums()['data/b.pic'], size: 3 });
    srv.log.length = 0;
    const s3 = await start(srv, store);
    await readAll(s3.files);
    expect(srv.bodies()).toEqual([]);
  });

  it('файл пропал из манифеста или сменился, но не читался — запись убирается (prune)', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A', 'data/b.pic': 'BB', 'data/c.sdb': 'C' });
    const store = memoryCacheStore();
    const s1 = await start(srv, store);
    await readAll(s1.files); await s1.cache.flush();
    srv.files.delete('data/c.sdb'); await srv.change('data/b.pic', 'X');
    const s2 = await start(srv, store);
    await s2.cache.flush();
    expect([...store.idx.keys()]).toEqual(['http://h/game/data/a.txt']);
    expect(s2.cache.stats().files).toBe(1);
  });

  it('битая (укороченная) или пропавшая запись — докачка с сети и перезапись', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'AAAA', 'data/b.pic': 'BB' });
    const store = memoryCacheStore();
    const s1 = await start(srv, store);
    await readAll(s1.files); await s1.cache.flush();
    store.bytes.set('http://h/game/data/a.txt', enc('AA')); // неполная
    store.bytes.delete('http://h/game/data/b.pic'); // оглавление есть, байт нет
    srv.log.length = 0;
    const s2 = await start(srv, store);
    expect(await readAll(s2.files)).toEqual({ 'data/a.txt': 'AAAA', 'data/b.pic': 'BB' });
    expect(srv.bodies().sort()).toEqual(['data/a.txt', 'data/b.pic']);
    await s2.cache.flush();
    expect(new TextDecoder().decode(store.bytes.get('http://h/game/data/a.txt'))).toBe('AAAA');
    srv.log.length = 0;
    await readAll((await start(srv, store)).files);
    expect(srv.bodies()).toEqual([]);
  });

  it('скачанное не совпало с манифестом — в копию не кладётся (без verify игра получает байты, как раньше)', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A' });
    srv.files.set('data/a.txt', enc('порча')); // манифест старый
    const store = memoryCacheStore();
    const s1 = await start(srv, store);
    expect(new TextDecoder().decode(await s1.files.read('data/a.txt'))).toBe('порча');
    await s1.cache.flush();
    expect(store.idx.size).toBe(0);
  });

  it('ошибка чтения хранилища — файл с сети', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A' });
    const store = memoryCacheStore();
    const s1 = await start(srv, store);
    await readAll(s1.files); await s1.cache.flush();
    const broken: CacheStore = { ...store, get: async () => { throw new Error('IndexedDB сломалась'); } };
    srv.log.length = 0;
    const s2 = await start(srv, broken);
    expect(await readAll(s2.files)).toEqual({ 'data/a.txt': 'A' });
    expect(srv.bodies()).toEqual(['data/a.txt']);
  });

  it('нехватка квоты: чтение с сети без исключения, копия выключается до конца вкладки', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A'.repeat(10), 'data/b.pic': 'B'.repeat(10), 'data/c.sdb': 'C'.repeat(10) });
    const store = memoryCacheStore({ quota: 15 });
    const s1 = await start(srv, store);
    const one = await s1.files.read('data/a.txt'); await s1.cache.flush(); // 10 байт — влезло
    expect(one.length).toBe(10);
    expect(await readAll(s1.files)).toEqual({ 'data/a.txt': 'A'.repeat(10), 'data/b.pic': 'B'.repeat(10), 'data/c.sdb': 'C'.repeat(10) });
    await s1.cache.flush();
    const st = s1.cache.stats();
    expect(st.off).toMatch(/QuotaExceededError/);
    expect(st.files).toBe(1);
    expect(localCopyLine(st)).toMatch(/выключена — QuotaExceededError.*файлы идут с сервера/);
    // после выключения — новых записей нет, чтения идут
    srv.log.length = 0;
    await s1.files.read('data/b.pic'); await s1.cache.flush();
    expect(srv.bodies()).toEqual(['data/b.pic']);
    expect(store.idx.size).toBe(1);
  });

  it('IndexedDB не открылась — источник без копии (как до этапа): openGameFiles без cache', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A' });
    const o = await openGameFiles({ mode: 'server', base: 'http://h/game/', fetch: srv.fetch });
    if (o.kind !== 'ready') throw new Error('ожидался ready');
    expect(new TextDecoder().decode(await o.files.read('data/a.txt'))).toBe('A');
    expect(srv.opts[0]).toBeUndefined(); // без копии — запрос манифеста тот же, что до этапа
    const cache = await LocalCopy.open(memoryCacheStore());
    const o2 = await openGameFiles({ mode: 'server', base: 'http://h/game/', fetch: srv.fetch, cache });
    if (o2.kind !== 'ready') throw new Error('ожидался ready');
    await o2.files.read('data/a.txt'); await cache.flush();
    expect(cache.stats().files).toBe(1);
  });

  it('сброс: копия пуста, следующее чтение — с сети и снова в копию; подписчики уведомлены', async () => {
    const srv = await fakeServer({ 'data/a.txt': 'A', 'data/b.pic': 'BB' });
    const store = memoryCacheStore();
    const s1 = await start(srv, store);
    let n = 0;
    const off = s1.cache.subscribe(() => n++);
    await readAll(s1.files); await s1.cache.flush();
    expect(n).toBeGreaterThan(0);
    s1.files.read('data/a.txt'); // запись в полёте не должна пережить сброс
    await s1.cache.reset();
    expect(s1.cache.stats()).toMatchObject({ files: 0, bytes: 0 });
    expect(store.idx.size).toBe(0);
    expect(localCopyLine(s1.cache.stats())).toBe('локальная копия: 0.0 МБ (0 файлов игры, 0 дорожек)');
    srv.log.length = 0;
    await s1.files.read('data/b.pic'); await s1.cache.flush();
    expect(srv.bodies()).toEqual(['data/b.pic']);
    expect(s1.cache.stats().files).toBe(1);
    off();
    const n0 = n;
    await s1.cache.reset();
    expect(n).toBe(n0);
  });

  it('сброс при сломанном хранилище — копия выключается, без исключения', async () => {
    const store = memoryCacheStore();
    const c = await LocalCopy.open({ ...store, clear: async () => { throw new Error('нет доступа'); } });
    await c.reset();
    expect(c.stats().off).toMatch(/нет доступа/);
    c.put('k', 'x', enc('1')); // выключена — не кладёт
    await c.flush();
    expect(store.idx.size).toBe(0);
  });

  it('пачки записи: больше предела байт — несколько транзакций', async () => {
    const store = memoryCacheStore();
    let calls = 0;
    const counted: CacheStore = { ...store, putMany: async i => { calls++; await store.putMany(i); } };
    const c = await LocalCopy.open(counted);
    const big = new Uint8Array(9 * 1024 * 1024); // 9 МБ × 2 > 16 МБ предела пачки
    const sum = await sha256Hex(big);
    c.put('x', sum, big); c.put('y', sum, big);
    await c.flush();
    expect(calls).toBe(2);
    expect(c.stats().files).toBe(2);
  });
});

describe('локальная копия музыки', () => {
  const opus = (s: string) => enc(s);
  async function musicServer() {
    const tracks: Record<string, Uint8Array> = { 'track02.opus': opus('T2'), 'track08.opus': opus('T8-8') };
    const json: MusicManifestJson = {
      format: 1, source: 'тест', codec: { name: 'opus', container: 'ogg', bitrateKbps: 96, encoder: 'x' }, pcm: { rate: 44100, channels: 2, bits: 16 },
      tracks: await Promise.all(Object.entries(tracks).map(async ([file, b], i) => ({ track: [2, 8][i], samples: 1, sectors: 1, pcmSha256: '', pcmMd5: '', lba: 0,
        imageOffset: 0, file, size: b.length, sha256: await sha256Hex(b) }))),
    };
    const log: string[] = [];
    const fetch = (async (url: string | URL | Request) => {
      const u = String(url).replace('http://h/music/', '');
      log.push(u);
      if (u === 'music-manifest.json') return new Response(JSON.stringify(json));
      return tracks[u] ? new Response(tracks[u] as Uint8Array<ArrayBuffer>) : new Response('нет', { status: 404 });
    }) as typeof globalThis.fetch;
    return { log, fetch, tracks };
  }

  it('дорожка качается целиком один раз, дальше — blob: из копии; без копии — прямой адрес, как раньше', async () => {
    const srv = await musicServer();
    const store = memoryCacheStore();
    const c1 = await LocalCopy.open(store);
    const m1 = await serverMusic({ base: 'http://h/music/', fetch: srv.fetch, cache: c1 });
    const r = await m1.source.open(8);
    expect(r.url).toMatch(/^blob:/);
    expect(r.type).toBe('audio/ogg');
    r.release();
    await c1.flush();
    expect(srv.log).toEqual(['music-manifest.json', 'track08.opus']);
    srv.log.length = 0;
    const c2 = await LocalCopy.open(store);
    const m2 = await serverMusic({ base: 'http://h/music/', fetch: srv.fetch, cache: c2 });
    expect((await m2.source.open(8)).url).toMatch(/^blob:/);
    expect(await (await m2.source.read(8)).text()).toBe('T8-8');
    expect(srv.log).toEqual(['music-manifest.json']);
    // read без копии в этой вкладке — тоже кладёт
    expect(await (await m2.source.read(2)).text()).toBe('T2');
    await c2.flush();
    expect(c2.stats()).toMatchObject({ files: 2, tracks: 2 });
    expect(localCopyLine(c2.stats())).toMatch(/^локальная копия: 0\.0 МБ \(0 файлов игры, 2 дорожек\)$/);
    const plain = await openMusic({ mode: 'server', base: 'http://h/music/', fetch: srv.fetch });
    expect((await plain.source.open(2)).url).toBe('http://h/music/track02.opus');
  });

  it('дорожки нет на сервере (404): open — прямой адрес (проигрыватель сообщит), read — MusicTrackMissing', async () => {
    const srv = await musicServer();
    delete srv.tracks['track02.opus'];
    const c = await LocalCopy.open(memoryCacheStore());
    const m = await openMusic({ mode: 'server', base: 'http://h/music/', fetch: srv.fetch, cache: c });
    expect((await m.source.open(2)).url).toBe('http://h/music/track02.opus');
    await expect(m.source.read(2)).rejects.toThrow(/Нет дорожки музыки 2/);
  });
});

describe('манифесты с ETag (плагины дев-сервера и preview)', async () => {
  const { sendManifest, etagOf } = await import('../src/platform/node/etag.ts');
  const { gameFilesPlugin, GAME_URL } = await import('../src/platform/node/vite-plugin.ts');
  class Res { statusCode = 200; headers: Record<string, string> = {}; body = ''; setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v; } end(b = '') { this.body = b; } }
  type H = (req: { url?: string; headers?: Record<string, string> }, res: Res) => void;

  it('ETag и no-cache; If-None-Match совпал — 304 без тела; другой — 200 с телом', () => {
    const r = new Res();
    sendManifest({ headers: {} } as never, r as never, 'abc', 'text/plain');
    expect(r.headers.etag).toBe(etagOf('abc'));
    expect(r.headers['cache-control']).toBe('no-cache');
    expect([r.statusCode, r.body]).toEqual([200, 'abc']);
    const r2 = new Res();
    sendManifest({ headers: { 'if-none-match': etagOf('abc') } } as never, r2 as never, 'abc', 'text/plain');
    expect([r2.statusCode, r2.body]).toEqual([304, '']);
    const r3 = new Res();
    sendManifest({ headers: { 'if-none-match': etagOf('old') } } as never, r3 as never, 'abc', 'text/plain');
    expect([r3.statusCode, r3.body]).toEqual([200, 'abc']);
  });

  it('/game/manifest.sha256 плагина: повторный запрос с ETag — 304', () => {
    const m = new Map<string, H>();
    (gameFilesPlugin().configureServer as (s: unknown) => void)({ middlewares: { use: (p: string, h: H) => m.set(p, h) } });
    const h = m.get(GAME_URL)!, r1 = new Res();
    h({ url: '/manifest.sha256', headers: {} }, r1);
    expect(r1.statusCode).toBe(200);
    expect(r1.body.length).toBeGreaterThan(1000);
    const r2 = new Res();
    h({ url: '/manifest.sha256', headers: { 'if-none-match': r1.headers.etag } }, r2);
    expect([r2.statusCode, r2.body]).toEqual([304, '']);
  });
});
