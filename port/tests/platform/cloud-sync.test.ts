// Этап 67 (критерии 1, 2, 4): клиент облачных сохранений (src/platform/cloud/) против НАСТОЯЩЕГО сервера этапа 65, поднятого
// локально дочерним процессом (tests/lib/cloud-server.ts: server/src/main.ts + server/scripts/dev-idp.ts, база в памяти,
// свободные порты). Вход, запись/чтение слота (метка не-ASCII), два «устройства» одного аккаунта, конфликт версий (обе развилки:
// «оставить мою», «взять из облака» с резервом), слот удалён в облаке, 401 (отозванный токен), 413, 429, сервер упал и поднялся,
// офлайн и повтор, «без токена — ни одного запроса», выход, удаление аккаунта, «локальное не удаляется», вход переживает
// перезагрузку. Правила — api.md §8. На боевой сервер не ходит.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { cloudServer, devIdp, type CloudServer, type Idp } from '../lib/cloud-server.ts';
import { CloudSync, errorText, type LocalSlots, type Timers } from '../../src/platform/cloud/sync.ts';
import { CloudApi, CloudError, type FetchFn } from '../../src/platform/cloud/api.ts';
import { cloudConfig, CLOUD_DEFAULTS, CLOUD_KEYS } from '../../src/platform/cloud/config.ts';
import { memoryKv, webKv, type KeyValue } from '../../src/platform/cloud/kv.ts';
import { isGzip, pack, PackError, unpack } from '../../src/platform/cloud/pack.ts';
import { memoryStore, sameContent } from '../../src/platform/store.ts';
import { storeSlots } from '../../src/app/cloud-saves.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array | undefined) => (b ? new TextDecoder().decode(b) : undefined);

/** Слоты «устройства» в памяти; метка — текст до «|» (как имя позиции в заголовке .tsg). */
function memSlots(): LocalSlots & { data: Map<number, Uint8Array>; backup: Map<number, Uint8Array>; writes: number } {
  const data = new Map<number, Uint8Array>(), backup = new Map<number, Uint8Array>();
  const me = {
    count: 10, data, backup, writes: 0,
    read: async (n: number) => data.get(n),
    // как storeSlots над memoryStore: сравнение и запись неделимы (без await между ними)
    async replace(n: number, expected: Uint8Array | undefined, b: Uint8Array) {
      const now = data.get(n);
      if (!sameContent(now, expected)) return { ok: false, now };
      me.writes++; data.set(n, b); return { ok: true, now: b };
    },
    // как slotTitle: только заголовок (64 байта) — иначе метка многомегабайтного слота не влезет в заголовок запроса
    label: (b: Uint8Array) => { const s = new TextDecoder().decode(b.subarray(0, 64)); const i = s.indexOf('|'); return i > 0 ? s.slice(0, i) : null; }, // число: TITLE_SIZE .tsg
    async writeBackup(n: number, b: Uint8Array) { backup.set(n, b); },
  };
  return me;
}

/** Ручные часы: таймеры срабатывают по fire(). */
function manualTimers(): Timers & { pending: Map<number, { f: () => void; ms: number }>; fire(): void; t: number } {
  let id = 0;
  const me = {
    t: Date.UTC(2026, 11, 17, 10, 0, 0), pending: new Map<number, { f: () => void; ms: number }>(),
    now: () => me.t,
    setTimeout: (f: () => void, ms: number) => { me.pending.set(++id, { f, ms }); return id; },
    clearTimeout: (h: unknown) => { me.pending.delete(h as number); },
    fire() { const all = [...me.pending.values()]; me.pending.clear(); for (const p of all) p.f(); },
  };
  return me;
}

interface Device { sync: CloudSync; slots: ReturnType<typeof memSlots>; kv: KeyValue & { data: Map<string, string> }; timers: ReturnType<typeof manualTimers>;
  requests: { method: string; url: string }[]; downloaded: number[]; offline: boolean;
  /** Перед запросом (подстроить «другое устройство» между списком и записью). */
  hook?: (method: string, url: string) => Promise<void> }

let idp: Idp, srv: CloudServer;
const tmp = mkdtempSync(join(tmpdir(), 'theo-cloud67-'));

function device(server: CloudServer = srv, kv = memoryKv(), slots = memSlots()): Device {
  const d = { slots, kv, timers: manualTimers(), requests: [] as { method: string; url: string }[], downloaded: [] as number[], offline: false } as Device;
  const f: FetchFn = async (url, init) => {
    d.requests.push({ method: init?.method ?? 'GET', url });
    if (d.offline) throw new TypeError('Failed to fetch');
    await d.hook?.(init?.method ?? 'GET', url);
    return fetch(url, init);
  };
  d.sync = new CloudSync({ config: { ...cloudConfig({ VITE_CLOUD_API: server.url }), retryFirstMs: 1000 }, fetch: f, kv, slots, timers: d.timers, onDownloaded: n => d.downloaded.push(n) });
  return d;
}
const signIn = async (d: Device, sub: string) => { await d.sync.signIn(await idp.credential(sub)); expect(d.sync.status().error).toBeNull(); };
const save = async (d: Device, n: number, text: string) => { d.slots.data.set(n, enc(text)); await d.sync.slotSaved(n); };
const token = (d: Device) => (JSON.parse(d.kv.get(CLOUD_KEYS.session)!) as { token: string }).token;
/** Случайные (несжимаемые) байты. */
function noise(n: number): Uint8Array {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); // число: предел getRandomValues
  return b;
}
/** Текст слота в облаке после распаковки (в облаке — gzip). */
const cloudText = async (d: Device, n: number) => dec(await unpack((await d.sync.api.read(n))!.bytes, CLOUD_DEFAULTS.maxUnpackedBytes));
const raw = (s: CloudServer, path: string, tok: string, method = 'GET') => fetch(`${s.url}${path}`, { method, headers: { Authorization: `Bearer ${tok}` } });

// общий сервер — с высокими пределами частоты: все «устройства» тестов — один IP (127.0.0.1); 429 — свой сервер ниже
const LOOSE = { RATE_IP_BURST: '100000', RATE_LOGIN_BURST: '100000', RATE_ACCOUNT_BURST: '100000' };
beforeAll(async () => { idp = await devIdp(); srv = await cloudServer(idp, LOOSE); });
afterAll(async () => { await srv?.stop(); await idp?.close(); rmSync(tmp, { recursive: true, force: true }); });

describe('без входа', () => {
  it('ни одного запроса: открытие страницы, сохранение, сверка, «сеть вернулась», выход', async () => {
    const d = device();
    d.slots.data.set(0, enc('a|1'));
    await d.sync.start(); await d.sync.slotSaved(0); await d.sync.sync(); await d.sync.online(); await d.sync.signOut(); await d.sync.deleteAccount();
    await d.sync.keepMine(0); await d.sync.takeCloud(0);
    expect(d.requests).toEqual([]);
    expect(d.sync.status()).toMatchObject({ signedIn: false, needLogin: false, error: null, issues: [], backups: [], lastSync: null });
    // и сам клиент API без токена не шлёт запрос
    await expect(d.sync.api.list()).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
    expect(d.requests).toEqual([]);
  });
});

describe('вход и синхронизация (настоящий сервер этапа 65)', () => {
  it('вход: токен сервера — в хранилище, ID-токен Google — нет; первая сверка отправляет локальные слоты (If-None-Match: *)', async () => {
    const d = device();
    d.slots.data.set(1, enc('Миссия 3 — «Ацтеки»|bytes-1'));
    const cred = await idp.credential('u-login');
    await d.sync.signIn(cred);
    const st = d.sync.status();
    expect(st).toMatchObject({ signedIn: true, needLogin: false, error: null, issues: [] });
    expect(st.lastSync).toMatch(/^2026-12-17T10:00:00/);
    expect([...d.kv.data.values()].join()).not.toContain(cred);
    expect(token(d)).toMatch(/^[\w-]{43}$/);
    const list = (await d.sync.api.list()).slots;
    const back = await d.sync.api.read(1);
    expect(isGzip(back!.bytes)).toBe(true); // в облаке — gzip; размер в списке — сжатый, как его знает сервер
    expect(list).toEqual([expect.objectContaining({ slot: 1, size: back!.bytes.length, label: 'Миссия 3 — «Ацтеки»' })]);
    expect(dec(await unpack(back!.bytes, CLOUD_DEFAULTS.maxUnpackedBytes))).toBe('Миссия 3 — «Ацтеки»|bytes-1');
    expect(back!.label).toBe('Миссия 3 — «Ацтеки»'); // не-ASCII метка — туда и обратно (X-Save-Label, encodeURIComponent)
    expect(await d.sync.api.read(7)).toBeNull();
    expect(await d.sync.api.me()).toEqual({ userId: expect.stringMatching(/^[\w-]{16}$/) });
  });

  it('два устройства: сохранил на одном — появилось на другом; правка — доезжает; локальное на втором не удаляется', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-two');
    await save(a, 2, 'Первое|v1');
    b.slots.data.set(9, enc('своё на B|x'));
    await signIn(b, 'u-two');
    expect(dec(b.slots.data.get(2))).toBe('Первое|v1');
    expect(b.downloaded).toEqual([2]);
    expect(dec(b.slots.data.get(9))).toBe('своё на B|x'); // своё B ушло в облако
    await a.sync.sync();
    expect(dec(a.slots.data.get(9))).toBe('своё на B|x');
    // A правит слот 2 → If-Match: base → B при следующей сверке (окно Load, открытие страницы) скачивает
    await save(a, 2, 'Второе|v2');
    const before = b.requests.length;
    await b.sync.sync();
    expect(dec(b.slots.data.get(2))).toBe('Второе|v2');
    expect(b.requests.slice(before).map(r => r.method)).toEqual(['GET', 'GET']); // список и чтение слота 2
    // сверка без изменений — только список
    const n = b.requests.length;
    await b.sync.sync();
    expect(b.requests.slice(n).map(r => `${r.method} ${new URL(r.url).pathname}`)).toEqual(['GET /v1/slots']);
  });

  it('вход переживает «перезагрузку»: новое CloudSync над тем же хранилищем — без входа, сверка при открытии страницы', async () => {
    const a = device();
    await signIn(a, 'u-reload');
    await save(a, 0, 'x|1');
    const again = device(srv, a.kv, a.slots);
    expect(again.sync.status().signedIn).toBe(true);
    await again.sync.start();
    expect(again.requests.map(r => new URL(r.url).pathname)).toEqual(['/v1/slots']);
    expect(again.sync.status()).toMatchObject({ signedIn: true, error: null });
  });

  it('конфликт: обе правки, «оставить мою» и «взять из облака» (резерв); ничего не теряется молча', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-conf'); await signIn(b, 'u-conf');
    await save(a, 3, 'общий|0');
    await b.sync.sync();
    expect(dec(b.slots.data.get(3))).toBe('общий|0');
    // обе стороны сохранили в слот 3; A — первым
    await save(a, 3, 'A|1');
    await save(b, 3, 'B|1');
    const is = b.sync.status().issues;
    expect(is).toEqual([{ slot: 3, kind: 'conflict', local: { size: 3, label: 'B', savedAt: expect.any(String) }, cloud: expect.objectContaining({ label: 'A', size: 3 }) }]);
    expect(dec(b.slots.data.get(3))).toBe('B|1'); // локальное не тронуто
    expect(await cloudText(a, 3)).toBe('A|1'); // облако не перезаписано
    // повторная сверка конфликт не снимает и ничего не пишет
    await b.sync.sync();
    expect(b.sync.status().issues.map(i => i.kind)).toEqual(['conflict']);
    expect(await cloudText(a, 3)).toBe('A|1');
    // «оставить мою»: PUT If-Match: "версия облака"
    await b.sync.keepMine(3);
    expect(b.sync.status().issues).toEqual([]);
    expect(await cloudText(a, 3)).toBe('B|1');
    await a.sync.sync();
    expect(dec(a.slots.data.get(3))).toBe('B|1'); // A не правил после своей отправки — скачал
    // снова конфликт; теперь «взять из облака»: локальная копия — в резерв, на её место — облако
    await save(b, 3, 'B|2');
    await save(a, 3, 'A|2');
    expect(a.sync.status().issues.map(i => i.kind)).toEqual(['conflict']);
    await a.sync.takeCloud(3);
    expect(dec(a.slots.data.get(3))).toBe('B|2');
    expect(dec(a.slots.backup.get(3))).toBe('A|2');
    expect(a.sync.status().backups).toEqual([{ slot: 3, savedAt: expect.any(String) }]);
    expect(a.sync.status().issues).toEqual([]);
    expect(a.downloaded).toContain(3);
  });

  it('конфликт: облако снова изменилось, пока игрок решал — «оставить мою» даёт новый конфликт (412), а не перезапись', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-race'); await signIn(b, 'u-race');
    await save(a, 4, 'A|1'); await b.sync.sync();
    await save(a, 4, 'A|2'); await save(b, 4, 'B|2');
    const v2 = b.sync.status().issues[0].cloud!.version;
    await save(a, 4, 'A|3');
    await b.sync.keepMine(4);
    const is = b.sync.status().issues;
    expect(is).toEqual([expect.objectContaining({ slot: 4, kind: 'conflict' })]);
    expect(is[0].cloud!.version).not.toBe(v2);
    expect(await cloudText(a, 4)).toBe('A|3');
  });

  it('те же байты на двух устройствах без общей версии — не конфликт: версия принимается', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-same');
    await save(a, 6, 'одно и то же|z');
    b.slots.data.set(6, enc('одно и то же|z'));
    await signIn(b, 'u-same');
    expect(b.sync.status().issues).toEqual([]);
    expect(b.downloaded).toEqual([]);
  });

  it('слот удалён в облаке: локальный не удаляется, пометка «удалён в облаке», «отправить заново»; без локального — забыть версию', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-del'); await signIn(b, 'u-del');
    await save(a, 5, 'пятый|1'); await save(a, 8, 'восьмой|1');
    await b.sync.sync();
    const v = (await b.sync.api.list()).slots.find(m => m.slot === 5)!.version;
    await b.sync.api.remove(5, v); // «другое устройство» удалило слот 5 (DELETE If-Match)
    await b.sync.api.remove(8);
    a.slots.data.delete(8); // слота 8 нет и локально
    await a.sync.sync();
    expect(a.sync.status().issues).toEqual([{ slot: 5, kind: 'deleted', local: expect.objectContaining({ label: 'пятый' }), cloud: null }]);
    expect(dec(a.slots.data.get(5))).toBe('пятый|1');
    await a.sync.sync(); // повторная сверка тоже ничего не удаляет и не шлёт
    expect(dec(a.slots.data.get(5))).toBe('пятый|1');
    expect((await a.sync.api.list()).slots.map(m => m.slot)).toEqual([]);
    await a.sync.keepMine(5);
    expect(a.sync.status().issues).toEqual([]);
    expect((await a.sync.api.list()).slots.map(m => m.slot)).toEqual([5]);
    // слот 8 (ни там, ни тут) не воскрешается
    a.slots.data.set(8, enc('новый восьмой|2'));
    await a.sync.sync();
    expect((await a.sync.api.list()).slots.map(m => m.slot)).toEqual([5, 8]);
  });

  it('слот удалили между списком и записью (412, slot: null) — «удалён в облаке»; «взять из облака» там — нечего', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-del2'); await signIn(b, 'u-del2');
    await save(a, 7, 's|1'); await b.sync.sync();
    a.hook = async (m, url) => { if (m === 'PUT' && url.endsWith('/v1/slots/7')) { a.hook = undefined; await b.sync.api.remove(7); } };
    await save(a, 7, 's|2'); // список — с версией base, PUT If-Match → 412, slot: null
    expect(a.sync.status().issues).toEqual([{ slot: 7, kind: 'deleted', local: expect.objectContaining({ label: 's' }), cloud: null }]);
    await a.sync.takeCloud(7); // в облаке пусто — остаётся пометка, локальное на месте
    expect(dec(a.slots.data.get(7))).toBe('s|2');
    expect(a.sync.status().issues.map(i => [i.slot, i.kind, i.cloud])).toEqual([[7, 'deleted', null]]);
    await a.sync.keepMine(7);
    expect(a.sync.status().issues).toEqual([]);
    expect(await cloudText(a, 7)).toBe('s|2');
  });

  it('401 (токен отозван на сервере): токен забыт, «войдите снова», локальные сохранения на месте, дальше — ни одного запроса', async () => {
    const a = device();
    await signIn(a, 'u-401');
    await save(a, 0, 'ноль|1');
    expect((await raw(srv, '/v1/auth/logout', token(a), 'POST')).status).toBe(204); // отзыв «с другого места»
    await save(a, 0, 'ноль|2');
    expect(a.sync.status()).toMatchObject({ signedIn: false, needLogin: true, error: expect.stringContaining('please sign in again') });
    expect(a.kv.get(CLOUD_KEYS.session)).toBeNull();
    expect(dec(a.slots.data.get(0))).toBe('ноль|2');
    const n = a.requests.length;
    await a.sync.sync(); await a.sync.slotSaved(0);
    expect(a.requests.length).toBe(n);
    expect(a.timers.pending.size).toBe(0);
    // вход снова — тем же аккаунтом: правка доезжает (версия облака — та же, base сохранился)
    await signIn(a, 'u-401');
    expect(await cloudText(a, 0)).toBe('ноль|2');
    expect(a.sync.status()).toMatchObject({ needLogin: false, issues: [] });
  });

  it('неверный ID-токен: ошибка «Google не подтвердил вход», входа нет, повторов нет', async () => {
    const a = device();
    await a.sync.signIn('not.a.jwt');
    expect(a.sync.status()).toMatchObject({ signedIn: false, needLogin: false, error: expect.stringContaining('Google did not confirm') });
    expect(a.timers.pending.size).toBe(0);
  });

  it('слишком большой и сжатым: несжимаемое > 2 МБ не уходит, слот помечен, остальные синхронизируются; повторно не шлётся', async () => {
    const a = device();
    await signIn(a, 'u-413');
    a.slots.data.set(1, noise(2 * 1024 * 1024 + 1)); // число: предел сервера 2 МБ (api.md §6) + 1; случайное — не сжимается
    a.slots.data.set(2, enc('мелкий|1'));
    await a.sync.sync();
    expect(a.sync.status().issues).toEqual([{ slot: 1, kind: 'too_large', local: expect.objectContaining({ size: 2 * 1024 * 1024 + 1 }), cloud: null }]);
    expect((await a.sync.api.list()).slots.map(m => m.slot)).toEqual([2]);
    const puts = () => a.requests.filter(r => r.method === 'PUT').length;
    const p = puts();
    await a.sync.sync();
    expect(puts()).toBe(p);
    expect(a.sync.status().issues.map(i => i.kind)).toEqual(['too_large']);
    // стал меньше — уходит
    a.slots.data.set(1, enc('теперь мелкий|1'));
    await a.sync.slotSaved(1);
    expect(a.sync.status().issues).toEqual([]);
    expect((await a.sync.api.list()).slots.map(m => m.slot)).toEqual([1, 2]);
  });

  it('выход: токен отозван на сервере и забыт; сохранения на месте; удаление аккаунта: слоты на сервере удалены, локальные — нет', async () => {
    const a = device();
    await signIn(a, 'u-out');
    await save(a, 0, 'x|1');
    const t = token(a);
    await a.sync.signOut();
    expect(a.sync.status()).toMatchObject({ signedIn: false, needLogin: false, error: null });
    expect((await raw(srv, '/v1/me', t)).status).toBe(401);
    expect(dec(a.slots.data.get(0))).toBe('x|1');
    await signIn(a, 'u-out');
    const t2 = token(a), b = device();
    await signIn(b, 'u-out');
    await a.sync.deleteAccount();
    expect(a.sync.status()).toMatchObject({ signedIn: false, error: null });
    expect(a.kv.get(CLOUD_KEYS.sync)).toBeNull();
    expect(dec(a.slots.data.get(0))).toBe('x|1');
    expect((await raw(srv, '/v1/me', t2)).status).toBe(401);
    // второе устройство того же аккаунта: 401 → «войдите снова», его сохранение на месте
    await b.sync.sync();
    expect(b.sync.status()).toMatchObject({ signedIn: false, needLogin: true });
    expect(dec(b.slots.data.get(0))).toBe('x|1');
    // новый вход тем же Google — новый пустой аккаунт; локальное уходит туда заново
    await signIn(a, 'u-out');
    expect((await a.sync.api.list()).slots.map(m => m.slot)).toEqual([0]);
  });
});

describe('сбои: сеть, сервер упал и поднялся, офлайн, 429', () => {
  it('офлайн: сохранение остаётся «грязным», повтор по таймеру с нарастающей задержкой; online — сразу', async () => {
    const a = device();
    await signIn(a, 'u-off');
    a.offline = true;
    await save(a, 0, 'офлайн|1');
    expect(a.sync.status()).toMatchObject({ signedIn: true, error: expect.stringContaining('can’t reach'), retryAt: a.timers.t + 1000 });
    expect([...a.timers.pending.values()].map(p => p.ms)).toEqual([1000]);
    a.timers.fire(); await a.sync.idle();
    expect([...a.timers.pending.values()].map(p => p.ms)).toEqual([2000]); // нарастает
    a.timers.fire(); await a.sync.idle();
    expect([...a.timers.pending.values()].map(p => p.ms)).toEqual([4000]);
    a.offline = false;
    await a.sync.online();
    expect(a.sync.status()).toMatchObject({ error: null, retryAt: null });
    expect(a.timers.pending.size).toBe(0);
    expect(await cloudText(a, 0)).toBe('офлайн|1');
    // online без сбоя — ничего не шлёт
    const n = a.requests.length;
    await a.sync.online();
    expect(a.requests.length).toBe(n);
  });

  it('сервер упал и поднялся (та же база на диске): повтор по таймеру отправляет слот', async () => {
    const s = await cloudServer(idp, { ...LOOSE, DB_PATH: join(tmp, 'restart.db') });
    try {
      const a = device(s);
      await signIn(a, 'u-crash');
      await s.stop();
      await save(a, 4, 'после сбоя|1');
      expect(a.sync.status().error).toContain('can’t reach');
      expect(dec(a.slots.data.get(4))).toBe('после сбоя|1');
      await s.restart();
      a.timers.fire(); await a.sync.idle();
      expect(a.sync.status()).toMatchObject({ signedIn: true, error: null, retryAt: null });
      expect(await cloudText(a, 4)).toBe('после сбоя|1');
    } finally { await s.stop(); }
  });

  it('429: повтор не раньше Retry-After; слот ждёт и уходит', async () => {
    const s = await cloudServer(idp, { RATE_ACCOUNT_BURST: '3', RATE_ACCOUNT_PER_MIN: '30' }); // число: ведро аккаунта — 3 запроса, 1 в 2 с
    try {
      const a = device(s);
      await signIn(a, 'u-429'); // 1 запрос с токеном (список)
      await save(a, 0, 'a|1'); // список + PUT = 3
      await save(a, 1, 'b|1'); // список — 429
      const st = a.sync.status();
      expect(st.error).toMatch(/too many requests.*in \d+ s/);
      const wait = [...a.timers.pending.values()][0].ms;
      expect(wait).toBeGreaterThanOrEqual(2000); // Retry-After ≥ 2 с > первой задержки 1 с
      expect(st.retryAt).toBe(a.timers.t + wait);
      // повтор — по таймеру (ведро пополняется по настоящим часам сервера: ждём столько же по-настоящему); сверке нужно два
      // запроса (список и PUT), ведро даёт один за 2 с — может понадобиться ещё повтор, тоже не раньше Retry-After
      for (let i = 0; i < 5 && a.timers.pending.size; i++) { // число: предел повторов теста
        const ms = [...a.timers.pending.values()][0].ms;
        expect(ms).toBeGreaterThanOrEqual(1000); // число: мс — не чаще Retry-After (≥ 1 с)
        await new Promise(r => setTimeout(r, ms + 200)); // число: мс запаса
        a.timers.fire(); await a.sync.idle();
      }
      expect(a.sync.status()).toMatchObject({ error: null, retryAt: null });
      expect(a.timers.pending.size).toBe(0);
      const rec = (JSON.parse(a.kv.get(CLOUD_KEYS.sync)!) as { slots: { base: string | null }[] }).slots;
      expect(rec[1].base).toMatch(/^[\w-]{12}$/); // слот 1 ушёл: версия облака запомнена
    } finally { await s.stop(); }
  }, 30_000);
});

// Этап 74 (критерий 1): игрок сохраняет в слот, пока клиент ждёт сеть. Свежее сохранение не теряется ни в одной ветке:
// перед записью в локальный слот клиент перечитывает его и сверяет с тем, по которому решал; отправка запоминает хэш
// отправленного (а не текущего) — изменённый за время PUT слот остаётся «грязным» и уходит следующей сверкой.
/** Игрок сохранил в слот n (как игра: запись в хранилище, затем slotSaved) — во время запроса. */
const freshSave = (d: Device, n: number, text: string) => { d.slots.data.set(n, enc(text)); return d.sync.slotSaved(n); };
const recOf = (d: Device, n: number) => (JSON.parse(d.kv.get(CLOUD_KEYS.sync)!) as { slots: { base: string | null; hash: string | null }[] }).slots[n];

describe('гонка: сохранение в слот, пока идёт запрос (этап 74)', () => {
  it('скачивание (локальная не изменена, облако изменилось): сохранение во время GET слота — не теряется, конфликт', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-race-dl'); await signIn(b, 'u-race-dl');
    await save(a, 3, 'общий|v1'); await b.sync.sync();
    expect(dec(b.slots.data.get(3))).toBe('общий|v1');
    await save(a, 3, 'A|v2');
    b.downloaded.length = 0;
    let queued: Promise<void> | undefined;
    b.timers.t += 60_000; // число: мс — сохранение игрока позже (время показывается в конфликте)
    b.hook = async (m, url) => { if (m === 'GET' && url.endsWith('/v1/slots/3')) { b.hook = undefined; queued = freshSave(b, 3, 'B|fresh'); } };
    await b.sync.sync(); await queued; await b.sync.idle();
    expect(dec(b.slots.data.get(3))).toBe('B|fresh'); // свежее сохранение на месте
    expect(b.sync.status().issues).toEqual([{ slot: 3, kind: 'conflict', local: { size: 7, label: 'B', savedAt: new Date(b.timers.t).toISOString() }, cloud: expect.objectContaining({ label: 'A', size: 4 }) }]);
    expect(b.downloaded).not.toContain(3);
    expect(await cloudText(a, 3)).toBe('A|v2'); // облако не перезаписано молча
    await b.sync.keepMine(3); // решение игрока
    expect(await cloudText(a, 3)).toBe('B|fresh');
  });

  it('скачивание (слота не было локально): слот появился во время GET — не теряется; те же байты — не конфликт', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-race-new'); await signIn(b, 'u-race-new');
    await save(a, 4, 'A|только в облаке'); await save(a, 5, 'одно|и то же');
    let queued: Promise<void> | undefined;
    b.hook = async (m, url) => {
      if (m === 'GET' && url.endsWith('/v1/slots/4')) queued = freshSave(b, 4, 'B|появился');
      if (m === 'GET' && url.endsWith('/v1/slots/5')) { b.hook = undefined; b.slots.data.set(5, enc('одно|и то же')); }
    };
    await b.sync.sync(); await queued; await b.sync.idle();
    expect(dec(b.slots.data.get(4))).toBe('B|появился');
    expect(b.sync.status().issues).toEqual([{ slot: 4, kind: 'conflict', local: expect.objectContaining({ label: 'B' }), cloud: expect.objectContaining({ label: 'A' }) }]);
    expect(dec(b.slots.data.get(5))).toBe('одно|и то же');
    expect(recOf(b, 5).base).toBe((await a.sync.api.list()).slots.find(m => m.slot === 5)!.version); // версия принята
    expect(await cloudText(a, 4)).toBe('A|только в облаке');
  });

  it('отправка: слот изменился, пока шёл PUT — запомнен хэш отправленного, свежее уходит следующей сверкой', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-race-put'); await signIn(b, 'u-race-put');
    let queued: Promise<void> | undefined;
    a.hook = async (m, url) => { if (m === 'PUT' && url.endsWith('/v1/slots/2')) { a.hook = undefined; queued = freshSave(a, 2, 'A|fresh'); } };
    await save(a, 2, 'A|old'); await queued; await a.sync.idle();
    expect(dec(a.slots.data.get(2))).toBe('A|fresh');
    expect(await cloudText(a, 2)).toBe('A|fresh');
    expect(a.sync.status()).toMatchObject({ error: null, issues: [] });
    expect(recOf(a, 2).hash).toBe(sha(enc('A|fresh')));
    await b.sync.sync();
    expect(dec(b.slots.data.get(2))).toBe('A|fresh');
    // даже без slotSaved (вкладку закрыли до уведомления) — «грязный» по содержимому: хэш базы — от отправленных байтов
    a.hook = async (m, url) => { if (m === 'PUT' && url.endsWith('/v1/slots/2')) { a.hook = undefined; a.slots.data.set(2, enc('A|silent')); } };
    await save(a, 2, 'A|old2');
    expect(recOf(a, 2).hash).toBe(sha(enc('A|old2')));
    await a.sync.sync();
    expect(await cloudText(a, 2)).toBe('A|silent');
  });

  it('сверка «изменены обе, байты те же» и 412: сохранение во время GET/PUT не объявляется синхронным', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-race-rec'); await signIn(b, 'u-race-rec');
    await save(a, 6, 'общий|v1'); await b.sync.sync();
    // reconcile: A и B сохранили одинаковое; B сверяется (dirty, облако изменилось), во время GET — свежее сохранение
    await save(a, 6, 'одно|v2');
    b.slots.data.set(6, enc('одно|v2'));
    let queued: Promise<void> | undefined;
    b.hook = async (m, url) => { if (m === 'GET' && url.endsWith('/v1/slots/6')) { b.hook = undefined; queued = freshSave(b, 6, 'B|fresh'); } };
    await b.sync.sync(); await queued; await b.sync.idle();
    expect(dec(b.slots.data.get(6))).toBe('B|fresh');
    expect(await cloudText(a, 6)).toBe('B|fresh');
    expect(b.sync.status().issues).toEqual([]);
    // 412: пока B отправлял, A записал те же байты; B во время PUT сохранил ещё раз
    await a.sync.sync();
    b.hook = async (m, url) => {
      if (m === 'PUT' && url.endsWith('/v1/slots/6')) { b.hook = undefined; await save(a, 6, 'B|3'); queued = freshSave(b, 6, 'B|4'); }
    };
    await save(b, 6, 'B|3'); await queued; await b.sync.idle();
    expect(dec(b.slots.data.get(6))).toBe('B|4');
    expect(await cloudText(a, 6)).toBe('B|4');
    expect(b.sync.status().issues).toEqual([]);
  });

  it('«оставить мою»: сохранение во время PUT уходит следом; «взять из облака»: сохранение во время замены — не теряется', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-race-keep'); await signIn(b, 'u-race-keep');
    await save(a, 1, 'общий|v1'); await b.sync.sync();
    await save(a, 1, 'A|2'); await save(b, 1, 'B|2');
    expect(b.sync.status().issues.map(i => i.kind)).toEqual(['conflict']);
    let queued: Promise<void> | undefined;
    b.hook = async (m, url) => { if (m === 'PUT' && url.endsWith('/v1/slots/1')) { b.hook = undefined; queued = freshSave(b, 1, 'B|3'); } };
    await b.sync.keepMine(1); await queued; await b.sync.idle();
    expect(await cloudText(a, 1)).toBe('B|3');
    expect(b.sync.status().issues).toEqual([]);
    // takeCloud: снова конфликт; игрок сохраняет, пока пишется резерв (между чтением слота и заменой)
    await a.sync.sync();
    expect(dec(a.slots.data.get(1))).toBe('B|3');
    await save(a, 1, 'A|4'); await save(b, 1, 'B|4');
    const wb = b.slots.writeBackup;
    b.slots.writeBackup = async (n, x) => { b.slots.writeBackup = wb; await wb(n, x); queued = freshSave(b, 1, 'B|5'); };
    await b.sync.takeCloud(1); await queued; await b.sync.idle();
    expect(dec(b.slots.data.get(1))).toBe('B|5'); // не заменено облаком
    expect(b.sync.status().issues).toEqual([expect.objectContaining({ slot: 1, kind: 'conflict', local: expect.objectContaining({ label: 'B' }) })]);
    expect(await cloudText(a, 1)).toBe('A|4');
    await b.sync.takeCloud(1); // повторно — уже без помех: резерв — свежее
    expect(dec(b.slots.data.get(1))).toBe('A|4');
    expect(dec(b.slots.backup.get(1))).toBe('B|5');
  });

  it('скачивание: слот исчез локально во время GET — не пишем сейчас, скачиваем следующей сверкой', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-race-gone'); await signIn(b, 'u-race-gone');
    await save(a, 8, 'v|1'); await b.sync.sync();
    await save(a, 8, 'v|2');
    b.hook = async (m, url) => { if (m === 'GET' && url.endsWith('/v1/slots/8')) { b.hook = undefined; b.slots.data.delete(8); } };
    await b.sync.sync();
    expect(b.slots.data.has(8)).toBe(false);
    expect(b.sync.status().issues).toEqual([]);
    await b.sync.sync();
    expect(dec(b.slots.data.get(8))).toBe('v|2');
  });

  it('настоящие слоты порта (storeSlots над хранилищем): запись игры вклинивается прямо в замену — сравнение и запись неделимы', async () => {
    const a = device(), store = memoryStore(), slots = storeSlots(store), kv = memoryKv();
    const b = new CloudSync({ config: cloudConfig({ VITE_CLOUD_API: srv.url }), fetch: (u, i) => fetch(u, i), kv, slots, timers: manualTimers() });
    await signIn(a, 'u-race-store'); await b.signIn(await idp.credential('u-race-store'));
    const path = 'save/save03.tsg', text = async () => dec(await store.get(path));
    await save(a, 3, 'общий|v1'); await b.sync();
    expect(await text()).toBe('общий|v1');
    // запись игры создана раньше замены (между «решили скачать» и записью): замена видит свежее — конфликт
    await save(a, 3, 'A|v2');
    const putIf = store.putIf;
    let game: Promise<void> | undefined;
    store.putIf = (p, e, x) => { store.putIf = putIf; game = store.putMany([[p, enc('B|игрок')]]); return putIf(p, e, x); };
    await b.sync(); await game;
    expect(await text()).toBe('B|игрок');
    expect(b.status().issues).toEqual([expect.objectContaining({ slot: 3, kind: 'conflict', local: expect.objectContaining({ size: enc('B|игрок').length }) })]);
    // запись игры создана сразу после замены: ложится поверх скачанного, слот «грязный» — следующая сверка не теряет его
    await b.takeCloud(3);
    expect(await text()).toBe('A|v2');
    await save(a, 3, 'A|v3');
    store.putIf = async (p, e, x) => { store.putIf = putIf; const r = await putIf(p, e, x); game = store.putMany([[p, enc('B|после')]]); return r; };
    await b.sync(); await game;
    expect(await text()).toBe('B|после');
    await b.sync();
    expect(await text()).toBe('B|после');
    expect(b.status().issues).toEqual([]); // локальное изменено после скачанной версии — просто уходит в облако
    expect(await cloudText(a, 3)).toBe('B|после');
    b.dispose();
  });

  it('локальный слот в gzip: сохранение во время распаковки не затирается распакованным старым', async () => {
    const a = device();
    await signIn(a, 'u-race-gz');
    await save(a, 7, 'партия|1');
    a.slots.data.set(7, gzipSync(enc('партия|1')));
    const read = a.slots.read;
    a.slots.read = async n => { const x = await read(n); if (n === 7) { a.slots.read = read; a.slots.data.set(7, enc('партия|свежая')); } return x; };
    await a.sync.sync(); await a.sync.idle();
    expect(dec(a.slots.data.get(7))).toBe('партия|свежая');
    expect(await cloudText(a, 7)).toBe('партия|свежая');
  });
});

/** Сжимаемое «сохранение» размера n: метка, затем повторяющиеся записи с небольшими отличиями (как таблицы .tsg). */
function bigSave(label: string, n: number, seed = 1): Uint8Array {
  const b = new Uint8Array(n), head = enc(`${label}|`);
  b.set(head);
  let x = seed;
  for (let i = head.length; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = i % 16 < 12 ? (i >> 4) & 0x3f : x >>> 29; } // число: ЛКГ и раскладка «записи» 16 байт
  return b;
}
const MAX = 2 * 1024 * 1024; // число: предел слота сервера (api.md §6)
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const putRaw = (d: Device, n: number, body: Uint8Array, ifMatch?: string) => fetch(`${srv.url}/v1/slots/${n}`, { method: 'PUT',
  headers: { Authorization: `Bearer ${token(d)}`, 'Content-Type': 'application/octet-stream', ...(ifMatch ? { 'If-Match': `"${ifMatch}"` } : { 'If-Match': '*' }) },
  body: body as Uint8Array<ArrayBuffer> });

describe('сжатие слота (gzip): предел сервера — на сжатый размер, сравнения — на несжатом', () => {
  it('слот 2,7 МБ уходит сжатым и возвращается на второе устройство байт в байт; в облаке — gzip меньше предела', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-gz-big'); await signIn(b, 'u-gz-big');
    const big = bigSave('Большая партия', 2_700_000);
    expect(big.length).toBeGreaterThan(MAX);
    a.slots.data.set(1, big);
    await a.sync.slotSaved(1);
    expect(a.sync.status()).toMatchObject({ error: null, issues: [] });
    const c = (await a.sync.api.read(1))!;
    expect(isGzip(c.bytes)).toBe(true);
    expect(c.bytes.length).toBeLessThan(MAX);
    expect((await a.sync.api.list()).slots).toEqual([expect.objectContaining({ slot: 1, size: c.bytes.length, label: 'Большая партия' })]);
    await b.sync.sync();
    expect(sha(b.slots.data.get(1)!)).toBe(sha(big));
    expect(b.slots.data.get(1)!.length).toBe(big.length);
    expect(b.downloaded).toEqual([1]);
    // сверка после — без изменений: только список (sha256 базовой копии — по несжатому)
    const n = b.requests.length;
    await b.sync.sync(); await a.sync.sync();
    expect(b.requests.slice(n).map(r => r.method)).toEqual(['GET']);
  });

  it('несжатый слот, записанный клиентом без сжатия (сырой PUT), читается как есть', async () => {
    const a = device(), old = device();
    await signIn(old, 'u-gz-old');
    const plain = bigSave('Старый клиент', 1_500_000, 7);
    expect((await putRaw(old, 4, plain)).ok).toBe(true);
    await signIn(a, 'u-gz-old');
    expect(sha(a.slots.data.get(4)!)).toBe(sha(plain));
    expect(a.sync.status().issues).toEqual([]);
    // правка на новом клиенте — уходит уже сжатой поверх несжатой версии
    a.slots.data.set(4, bigSave('Старый клиент', 1_500_000, 8));
    await a.sync.slotSaved(4);
    expect(isGzip((await a.sync.api.read(4))!.bytes)).toBe(true);
  });

  it('несжимаемый слот > 2 МБ: «слишком большой», локальное цело, ни одного PUT, повторов нет', async () => {
    const a = device();
    await signIn(a, 'u-gz-noise');
    const x = noise(MAX + 100_000);
    a.slots.data.set(3, x);
    await a.sync.slotSaved(3); await a.sync.sync(); await a.sync.online();
    expect(a.sync.status()).toMatchObject({ error: null, issues: [expect.objectContaining({ slot: 3, kind: 'too_large', local: expect.objectContaining({ size: x.length }) })] });
    expect(a.requests.filter(r => r.method === 'PUT')).toEqual([]);
    expect(a.timers.pending.size).toBe(0);
    expect(a.slots.data.get(3)).toBe(x);
  });

  it('413 от сервера (лимиты не пришли) — по сжатому телу; те же байты повторно не шлются', async () => {
    const a = device();
    await signIn(a, 'u-gz-413');
    a.sync.api.list = async function () { return { ...(await CloudApi.prototype.list.call(this)), limits: null }; }; // старый сервер без limits
    a.slots.data.set(2, noise(MAX + 10));
    await a.sync.sync();
    expect(a.sync.status().issues.map(i => [i.slot, i.kind])).toEqual([[2, 'too_large']]);
    const puts = a.requests.filter(r => r.method === 'PUT').length;
    expect(puts).toBe(1);
    await a.sync.sync();
    expect(a.requests.filter(r => r.method === 'PUT').length).toBe(puts);
  });

  it('битый gzip в облаке: «повреждён в облаке», локальное цело, «взять из облака» не трогает его; «заменить моей» — чинит', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-gz-bad'); await signIn(b, 'u-gz-bad');
    await save(a, 5, 'целое|1'); await b.sync.sync();
    expect(dec(b.slots.data.get(5))).toBe('целое|1');
    const bad = new Uint8Array([0x1f, 0x8b, 0x08, 0, 0, 0, 0, 0, 0, 3, 0xde, 0xad, 0xbe, 0xef, 1, 2, 3]); // число: заголовок gzip + мусор
    expect((await putRaw(a, 5, bad)).ok).toBe(true);
    expect((await putRaw(a, 6, bad)).ok).toBe(true); // слот 6 — только в облаке, у B его нет
    await save(b, 5, 'моё|2'); // dirty: облако изменилось — скачать и сравнить → не распаковалось
    expect(b.sync.status().issues.map(i => [i.slot, i.kind])).toEqual([[5, 'broken'], [6, 'broken']]);
    expect(b.sync.status().issues[0]).toMatchObject({ local: expect.objectContaining({ label: 'моё' }), cloud: expect.objectContaining({ size: bad.length }) });
    expect(b.sync.status().error).toBeNull();
    expect(dec(b.slots.data.get(5))).toBe('моё|2');
    expect(b.slots.data.has(6)).toBe(false);
    expect(b.timers.pending.size).toBe(0);
    // A не правил слот 5 после своей отправки (не dirty) — скачать нечего: тоже «повреждён», его локальное цело
    await a.sync.sync();
    expect(dec(a.slots.data.get(5))).toBe('целое|1');
    expect(a.sync.status().issues.map(i => [i.slot, i.kind])).toEqual([[5, 'broken'], [6, 'broken']]);
    await b.sync.takeCloud(5);
    expect(dec(b.slots.data.get(5))).toBe('моё|2');
    expect(b.slots.backup.size).toBe(0);
    expect(b.sync.status().issues.map(i => [i.slot, i.kind])).toEqual([[5, 'broken'], [6, 'broken']]);
    await b.sync.keepMine(5);
    expect(await cloudText(b, 5)).toBe('моё|2');
    expect(b.sync.status().issues.map(i => [i.slot, i.kind])).toEqual([[6, 'broken']]);
    // 412 при отправке, а облако за это время стало битым — тоже «повреждён», не ошибка
    b.hook = async (m, url) => { if (m === 'PUT' && url.endsWith('/v1/slots/5')) { b.hook = undefined; await putRaw(a, 5, bad); } };
    await save(b, 5, 'моё|3');
    expect(b.sync.status().issues.map(i => [i.slot, i.kind])).toEqual([[5, 'broken'], [6, 'broken']]);
    expect(dec(b.slots.data.get(5))).toBe('моё|3');
  });

  it('одинаковое содержимое при разных сжатых байтах — не конфликт (и при сверке, и при 412)', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-gz-same');
    const body = bigSave('одно и то же', 300_000, 3);
    a.slots.data.set(2, body);
    await a.sync.slotSaved(2);
    const other = gzipSync(body, { level: 1 }); // другой клиент сжал иначе
    const ours = (await a.sync.api.read(2))!.bytes;
    expect(sha(other)).not.toBe(sha(ours));
    // B: те же байты локально, без общей версии; в облаке — иначе сжатое
    const v = (await a.sync.api.list()).slots[0].version;
    expect((await putRaw(a, 2, other, v)).ok).toBe(true);
    b.slots.data.set(2, body.slice());
    await signIn(b, 'u-gz-same');
    expect(b.sync.status().issues).toEqual([]);
    expect(b.downloaded).toEqual([]);
    await a.sync.sync(); // A не правил — принял новую версию (скачал то же содержимое)
    expect(sha(a.slots.data.get(2)!)).toBe(sha(body));
    // 412: пока A отправлял правку, «другой клиент» записал то же содержимое иначе сжатым — версия принимается, конфликта нет
    const next = bigSave('одно и то же', 300_000, 4);
    a.hook = async (m, url) => { if (m === 'PUT' && url.endsWith('/v1/slots/2')) { a.hook = undefined; await putRaw(b, 2, gzipSync(next, { level: 9 })); } };
    a.slots.data.set(2, next);
    await a.sync.slotSaved(2);
    expect(a.sync.status()).toMatchObject({ error: null, issues: [] });
    const puts = a.requests.filter(r => r.method === 'PUT').length;
    await a.sync.sync(); // версия облака принята как база: больше не отправляет
    expect(a.requests.filter(r => r.method === 'PUT').length).toBe(puts);
    // настоящий конфликт — размер облачной версии показывается несжатым
    await save(a, 2, 'A|x'); await save(b, 2, 'Bb|y');
    expect(b.sync.status().issues).toEqual([expect.objectContaining({ slot: 2, kind: 'conflict', local: expect.objectContaining({ size: 4 }), cloud: expect.objectContaining({ size: 3, label: 'A' }) })]);
  });

  it('локальный слот в gzip (скачал клиент без сжатия): при сверке распаковывается на месте, Load перечитывает', async () => {
    const a = device();
    await signIn(a, 'u-gz-local');
    await save(a, 7, 'партия|1');
    a.slots.data.set(7, gzipSync(enc('партия|1')));
    a.slots.data.set(8, new Uint8Array([0x1f, 0x8b, 0x08, 9, 9])); // битый — остаётся как есть (это не наше сжатие)
    a.downloaded.length = 0;
    await a.sync.sync();
    expect(dec(a.slots.data.get(7))).toBe('партия|1');
    expect(a.downloaded).toContain(7);
    expect(a.sync.status()).toMatchObject({ error: null, issues: [] });
    expect(await cloudText(a, 7)).toBe('партия|1');
    expect([...a.slots.data.get(8)!]).toEqual([0x1f, 0x8b, 0x08, 9, 9]);
  });

  it('нет CompressionStream (старый браузер): отправляет несжатым; другие клиенты читают как есть', async () => {
    const a = device(), b = device();
    await signIn(a, 'u-gz-nocs'); await signIn(b, 'u-gz-nocs');
    vi.stubGlobal('CompressionStream', undefined);
    try { await save(a, 0, 'без сжатия|1'); } finally { vi.unstubAllGlobals(); }
    expect(dec((await a.sync.api.read(0))!.bytes)).toBe('без сжатия|1');
    await b.sync.sync();
    expect(dec(b.slots.data.get(0))).toBe('без сжатия|1');
  });

  it('pack/unpack: сигнатура, несжатое как есть, без DecompressionStream — ошибка, предел распаковки', async () => {
    const t = enc('x'.repeat(10_000));
    const z = await pack(t);
    expect(isGzip(z)).toBe(true);
    expect(z.length).toBeLessThan(t.length);
    expect(await unpack(z, 1e6)).toEqual(t);
    expect(await unpack(t, 1e6)).toBe(t);
    expect(isGzip(new Uint8Array([0x1f, 0x8b]))).toBe(false);
    expect(await pack(t, null)).toBe(t);
    await expect(unpack(z, 1e6, null)).rejects.toBeInstanceOf(PackError);
    await expect(unpack(z, 9_999)).rejects.toThrow(/more than 9999 bytes/);
    await expect(unpack(z.slice(0, z.length - 5), 1e6)).rejects.toThrow(/damaged gzip/);
  });
});

const HUMAN = '/home/vscode/workspace/theocracy/work/human-saves';
describe.skipIf(!existsSync(HUMAN))('настоящие сохранения человека (work/human-saves, не в git; в CI каталога нет — пропуск)', () => {
  it('все 10 уходят в облако и возвращаются на второе устройство байт в байт', async () => {
    const files = readdirSync(HUMAN).filter(f => /^save\d\d\.tsg$/.test(f)).sort();
    expect(files.length).toBe(10);
    const a = device(), b = device(), rows: string[] = [];
    await signIn(a, 'u-human'); await signIn(b, 'u-human');
    for (const f of files) a.slots.data.set(Number(f.slice(4, 6)), new Uint8Array(readFileSync(join(HUMAN, f))));
    await a.sync.sync();
    expect(a.sync.status()).toMatchObject({ error: null, issues: [] });
    const listed = new Map((await a.sync.api.list()).slots.map(m => [m.slot, m.size]));
    await b.sync.sync();
    for (const f of files) {
      const n = Number(f.slice(4, 6)), mine = a.slots.data.get(n)!;
      expect(isGzip(mine), f).toBe(false); // .tsg не начинается с сигнатуры gzip
      expect(sha(b.slots.data.get(n)!), f).toBe(sha(mine));
      expect(listed.get(n)!, f).toBeLessThan(MAX);
      rows.push(`${f}\t${mine.length}\t${listed.get(n)}`);
    }
    console.log(`файл\tразмер\tсжатый\n${rows.join('\n')}`);
  }, 60_000);
});

describe('части клиента', () => {
  it('errorText: каждая ветка — по-русски', () => {
    const t = (st: number, code: string, ra?: number) => errorText(new CloudError(st, code, 'x', ra === undefined ? {} : { retryAfter: ra }));
    expect(t(0, 'network')).toMatch(/can’t reach/);
    expect(t(401, 'invalid_google_token')).toMatch(/Google did not confirm/);
    expect(t(401, 'invalid_token')).toMatch(/please sign in again/);
    expect(t(503, 'google_unavailable')).toMatch(/reach Google/);
    expect(t(429, 'rate_limited', 12)).toMatch(/in 12 s/);
    expect(t(429, 'rate_limited')).toMatch(/in … s/);
    expect(t(507, 'storage_full')).toMatch(/is full/);
    expect(t(500, 'internal')).toMatch(/HTTP 500/);
    expect(t(403, 'origin_not_allowed')).toMatch(/from this site address/);
    expect(t(400, 'bad_label')).toBe('cloud error: bad_label (HTTP 400)');
    expect(errorText(new Error('boom'))).toBe('cloud error: boom');
    expect(errorText('str')).toBe('cloud error: str');
    expect(new CloudError(507, 'storage_full', '').transient).toBe(true);
    expect(new CloudError(413, 'payload_too_large', '').transient).toBe(false);
  });

  it('ошибка не от сервера (хранилище слотов упало) — в состояние, без повторов', async () => {
    const a = device();
    await signIn(a, 'u-local-err');
    a.slots.read = async () => { throw new Error('IndexedDB сломалась'); };
    await a.sync.sync();
    expect(a.sync.status().error).toBe('cloud error: IndexedDB сломалась');
    expect(a.timers.pending.size).toBe(0);
  });

  it('ответ без JSON-тела ошибки: code http_<статус>; Retry-After из тела, если нет заголовка', async () => {
    const api = (r: Response) => new CloudApi('http://x', async () => r, () => 'tok', 1000);
    await expect(api(new Response('oops', { status: 502 })).list()).rejects.toMatchObject({ status: 502, code: 'http_502' });
    await expect(api(new Response(JSON.stringify({ error: { code: 'rate_limited', message: 'm' }, retryAfter: 7 }), { status: 429 })).list())
      .rejects.toMatchObject({ code: 'rate_limited', retryAfter: 7 });
    const e = await api(new Response(JSON.stringify({ error: { code: 'version_mismatch', message: 'm' }, slot: null }), { status: 412 }))
      .write(0, enc('x'), null, { force: true }).catch(x => x as CloudError);
    expect(e).toMatchObject({ status: 412, slot: null });
  });

  it('ответ 413 (лимиты сервера не пришли) — «слишком большой», без повторов; 507 — сохранение ждёт, повтор позже', async () => {
    let put = 413, puts = 0;
    const f: FetchFn = async (_url, init) => {
      if (init?.method === 'PUT') { puts++; return new Response(JSON.stringify({ error: { code: put === 413 ? 'payload_too_large' : 'storage_full', message: 'm' } }), { status: put }); }
      return new Response(JSON.stringify({ slots: [] }));
    };
    const kv = memoryKv({ [CLOUD_KEYS.session]: JSON.stringify({ token: 't', userId: 'u' }) }), slots = memSlots(), timers = manualTimers();
    const s = new CloudSync({ config: CLOUD_DEFAULTS, fetch: f, kv, slots, timers });
    slots.data.set(0, enc('big|1'));
    await s.start();
    expect(s.status().issues.map(i => [i.slot, i.kind])).toEqual([[0, 'too_large']]);
    await s.sync();
    expect(puts).toBe(1);
    put = 507;
    slots.data.set(0, enc('big|2'));
    await s.slotSaved(0);
    expect(puts).toBe(2);
    expect(s.status()).toMatchObject({ error: expect.stringContaining('is full') });
    expect(timers.pending.size).toBe(1);
    s.dispose();
    expect(timers.pending.size).toBe(0);
  });

  it('обрыв соединения при отправке тела больше предела (сервер ответил 413 и закрыл соединение, не дочитав) — «слишком большой», без повторов (этап 74)', async () => {
    // как undici: сервер отвечает 413 до чтения тела и закрывает соединение — запись тела получает EPIPE, fetch — «fetch failed»
    let puts = 0, limits: object | undefined;
    const f: FetchFn = async (_url, init) => {
      if (init?.method === 'PUT') { puts++; throw new TypeError('fetch failed', { cause: Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }) }); }
      return new Response(JSON.stringify({ slots: [], ...(limits ? { limits } : {}) }));
    };
    const kv = memoryKv({ [CLOUD_KEYS.session]: JSON.stringify({ token: 't', userId: 'u' }) }), slots = memSlots(), timers = manualTimers();
    const s = new CloudSync({ config: CLOUD_DEFAULTS, fetch: f, kv, slots, timers });
    // лимитов в списке нет — предел api.md §6 из настроек (config.ts)
    slots.data.set(0, noise(CLOUD_DEFAULTS.maxSlotBytes + 1));
    await s.start();
    expect(s.status()).toMatchObject({ error: null, issues: [expect.objectContaining({ slot: 0, kind: 'too_large' })] });
    expect(timers.pending.size).toBe(0);
    await s.sync(); await s.online();
    expect(puts).toBe(1); // те же байты повторно не шлются
    // обрыв на теле не больше предела — обычный сбой сети: слот ждёт, повтор позже
    slots.data.set(2, noise(CLOUD_DEFAULTS.maxSlotBytes - 100_000)); // число: байт — сжатым всё ещё меньше предела
    await s.slotSaved(2);
    expect(puts).toBe(2);
    expect(s.status()).toMatchObject({ error: expect.stringContaining('can’t reach'), issues: [expect.objectContaining({ slot: 0, kind: 'too_large' })] });
    expect(timers.pending.size).toBe(1);
    // сервер прислал свой предел: больше него не уходит вовсе (без PUT); обрыв на теле в пределе — сбой сети, не «слишком большой»
    limits = { slotCount: 10, maxSlotBytes: 1000, maxLabelBytes: 200 }; // число: байт — маленький предел теста
    slots.data.delete(2);
    slots.data.set(1, noise(900)); // число: байт — сжатым (gzip несжимаемого) всё ещё меньше 1000
    await s.sync();
    expect(puts).toBe(3);
    expect(s.status()).toMatchObject({ error: expect.stringContaining('can’t reach'), issues: [expect.objectContaining({ slot: 0, kind: 'too_large' })] });
    s.dispose();
  });

  it('PUT: заголовки условия и метки — по api.md §4', async () => {
    const seen: Record<string, string>[] = [];
    const api = new CloudApi('http://x', async (_u, init) => { seen.push({ ...(init!.headers as Record<string, string>) }); return new Response('{"slot":0,"size":1,"version":"v","label":null,"updatedAt":"t"}'); }, () => 'tok', 1000);
    await api.write(0, enc('x'), 'Миссия', { ifMatch: 'abc' });
    await api.write(0, enc('x'), null, { ifNoneMatch: true });
    await api.write(0, enc('x'), null, { force: true });
    expect(seen.map(h => [h['If-Match'], h['If-None-Match'], h['X-Save-Label'], h.Authorization])).toEqual([
      ['"abc"', undefined, encodeURIComponent('Миссия'), 'Bearer tok'], [undefined, '*', undefined, 'Bearer tok'], ['*', undefined, undefined, 'Bearer tok']]);
  });

  it('настройки: боевой адрес по умолчанию; VITE_CLOUD_API / VITE_GOOGLE_CLIENT_ID переопределяют', () => {
    expect(cloudConfig()).toEqual(CLOUD_DEFAULTS);
    expect(CLOUD_DEFAULTS.api).toBe('https://theocracy.tihonove.dev');
    expect(cloudConfig({ VITE_CLOUD_API: ' http://localhost:5192/ ', VITE_GOOGLE_CLIENT_ID: 'id' })).toMatchObject({ api: 'http://localhost:5192', clientId: 'id' });
    expect(cloudConfig({ VITE_CLOUD_API: '' }).api).toBe(CLOUD_DEFAULTS.api);
  });

  it('один файл настроек: боевой адрес, Client ID и адрес скрипта Google в src/ — только в platform/cloud/config.ts', () => {
    const src = new URL('../../src/', import.meta.url).pathname;
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
    const needles = [CLOUD_DEFAULTS.api, 'theocracy.tihonove.dev', CLOUD_DEFAULTS.clientId, '936100227183', CLOUD_DEFAULTS.gisUrl, 'localhost:5192'];
    const hits = walk(src).filter(f => /\.(ts|js|html)$/.test(f)).flatMap(f => needles.filter(n => readFileSync(f, 'utf8').includes(n)).map(n => `${relative(src, f)}: ${n}`));
    expect(hits.filter(h => !h.startsWith('platform/cloud/config.ts:'))).toEqual([]);
    expect(hits.length).toBeGreaterThanOrEqual(3); // боевой адрес, Client ID, скрипт Google — в config.ts (иначе тест ничего не проверяет)
  });

  it('webKv: localStorage; сбой хранилища — память до перезагрузки; без localStorage — память', () => {
    const store = new Map<string, string>();
    const ok = webKv({ getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); }, removeItem: k => { store.delete(k); } });
    ok.set('a', '1'); expect(store.get('a')).toBe('1'); expect(ok.get('a')).toBe('1');
    ok.remove('a'); expect(ok.get('a')).toBeNull();
    const broken = webKv({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('no'); } });
    broken.set('a', '1'); expect(broken.get('a')).toBe('1'); broken.remove('a'); expect(broken.get('a')).toBeNull();
    const none = webKv(null);
    none.set('k', 'v'); expect(none.get('k')).toBe('v');
    // битое содержимое — как будто входа нет
    const kv = memoryKv({ [CLOUD_KEYS.session]: '{', [CLOUD_KEYS.sync]: '[' });
    const d = device(srv, kv);
    expect(d.sync.status()).toMatchObject({ signedIn: false });
    kv.set(CLOUD_KEYS.session, JSON.stringify({ token: 't', userId: 'u' }));
    expect(d.sync.status()).toMatchObject({ signedIn: true, lastSync: null, backups: [] });
    d.sync.dispose();
  });
});
