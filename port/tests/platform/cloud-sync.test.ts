// Этап 67 (критерии 1, 2, 4): клиент облачных сохранений (src/platform/cloud/) против НАСТОЯЩЕГО сервера этапа 65, поднятого
// локально дочерним процессом (tests/lib/cloud-server.ts: server/src/main.ts + server/scripts/dev-idp.ts, база в памяти,
// свободные порты). Вход, запись/чтение слота (метка не-ASCII), два «устройства» одного аккаунта, конфликт версий (обе развилки:
// «оставить мою», «взять из облака» с резервом), слот удалён в облаке, 401 (отозванный токен), 413, 429, сервер упал и поднялся,
// офлайн и повтор, «без токена — ни одного запроса», выход, удаление аккаунта, «локальное не удаляется», вход переживает
// перезагрузку. Правила — api.md §8. На боевой сервер не ходит.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { cloudServer, devIdp, type CloudServer, type Idp } from '../lib/cloud-server.ts';
import { CloudSync, errorText, type LocalSlots, type Timers } from '../../src/platform/cloud/sync.ts';
import { CloudApi, CloudError, type FetchFn } from '../../src/platform/cloud/api.ts';
import { cloudConfig, CLOUD_DEFAULTS, CLOUD_KEYS } from '../../src/platform/cloud/config.ts';
import { memoryKv, webKv, type KeyValue } from '../../src/platform/cloud/kv.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array | undefined) => (b ? new TextDecoder().decode(b) : undefined);

/** Слоты «устройства» в памяти; метка — текст до «|» (как имя позиции в заголовке .tsg). */
function memSlots(): LocalSlots & { data: Map<number, Uint8Array>; backup: Map<number, Uint8Array>; writes: number } {
  const data = new Map<number, Uint8Array>(), backup = new Map<number, Uint8Array>();
  const me = {
    count: 10, data, backup, writes: 0,
    read: async (n: number) => data.get(n),
    async write(n: number, b: Uint8Array) { me.writes++; data.set(n, b); },
    label: (b: Uint8Array) => { const s = new TextDecoder().decode(b); const i = s.indexOf('|'); return i > 0 ? s.slice(0, i) : null; },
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
    expect(list).toEqual([expect.objectContaining({ slot: 1, size: enc('Миссия 3 — «Ацтеки»|bytes-1').length, label: 'Миссия 3 — «Ацтеки»' })]);
    const back = await d.sync.api.read(1);
    expect(dec(back!.bytes)).toBe('Миссия 3 — «Ацтеки»|bytes-1');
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
    expect(dec((await a.sync.api.read(3))!.bytes)).toBe('A|1'); // облако не перезаписано
    // повторная сверка конфликт не снимает и ничего не пишет
    await b.sync.sync();
    expect(b.sync.status().issues.map(i => i.kind)).toEqual(['conflict']);
    expect(dec((await a.sync.api.read(3))!.bytes)).toBe('A|1');
    // «оставить мою»: PUT If-Match: "версия облака"
    await b.sync.keepMine(3);
    expect(b.sync.status().issues).toEqual([]);
    expect(dec((await a.sync.api.read(3))!.bytes)).toBe('B|1');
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
    expect(dec((await a.sync.api.read(4))!.bytes)).toBe('A|3');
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
    expect(dec((await a.sync.api.read(7))!.bytes)).toBe('s|2');
  });

  it('401 (токен отозван на сервере): токен забыт, «войдите снова», локальные сохранения на месте, дальше — ни одного запроса', async () => {
    const a = device();
    await signIn(a, 'u-401');
    await save(a, 0, 'ноль|1');
    expect((await raw(srv, '/v1/auth/logout', token(a), 'POST')).status).toBe(204); // отзыв «с другого места»
    await save(a, 0, 'ноль|2');
    expect(a.sync.status()).toMatchObject({ signedIn: false, needLogin: true, error: expect.stringContaining('войдите снова') });
    expect(a.kv.get(CLOUD_KEYS.session)).toBeNull();
    expect(dec(a.slots.data.get(0))).toBe('ноль|2');
    const n = a.requests.length;
    await a.sync.sync(); await a.sync.slotSaved(0);
    expect(a.requests.length).toBe(n);
    expect(a.timers.pending.size).toBe(0);
    // вход снова — тем же аккаунтом: правка доезжает (версия облака — та же, base сохранился)
    await signIn(a, 'u-401');
    expect(dec((await a.sync.api.read(0))!.bytes)).toBe('ноль|2');
    expect(a.sync.status()).toMatchObject({ needLogin: false, issues: [] });
  });

  it('неверный ID-токен: ошибка «Google не подтвердил вход», входа нет, повторов нет', async () => {
    const a = device();
    await a.sync.signIn('not.a.jwt');
    expect(a.sync.status()).toMatchObject({ signedIn: false, needLogin: false, error: expect.stringContaining('Google не подтвердил') });
    expect(a.timers.pending.size).toBe(0);
  });

  it('413: сохранение больше 2 МБ не уходит, слот помечен, остальные синхронизируются; те же байты повторно не шлются', async () => {
    const a = device();
    await signIn(a, 'u-413');
    a.slots.data.set(1, new Uint8Array(2 * 1024 * 1024 + 1)); // число: предел сервера 2 МБ (api.md §6) + 1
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
    expect(a.sync.status()).toMatchObject({ signedIn: true, error: expect.stringContaining('недоступен'), retryAt: a.timers.t + 1000 });
    expect([...a.timers.pending.values()].map(p => p.ms)).toEqual([1000]);
    a.timers.fire(); await a.sync.idle();
    expect([...a.timers.pending.values()].map(p => p.ms)).toEqual([2000]); // нарастает
    a.timers.fire(); await a.sync.idle();
    expect([...a.timers.pending.values()].map(p => p.ms)).toEqual([4000]);
    a.offline = false;
    await a.sync.online();
    expect(a.sync.status()).toMatchObject({ error: null, retryAt: null });
    expect(a.timers.pending.size).toBe(0);
    expect(dec((await a.sync.api.read(0))!.bytes)).toBe('офлайн|1');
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
      expect(a.sync.status().error).toContain('недоступен');
      expect(dec(a.slots.data.get(4))).toBe('после сбоя|1');
      await s.restart();
      a.timers.fire(); await a.sync.idle();
      expect(a.sync.status()).toMatchObject({ signedIn: true, error: null, retryAt: null });
      expect(dec((await a.sync.api.read(4))!.bytes)).toBe('после сбоя|1');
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
      expect(st.error).toMatch(/слишком частые запросы.*через \d+ с/);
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

describe('части клиента', () => {
  it('errorText: каждая ветка — по-русски', () => {
    const t = (st: number, code: string, ra?: number) => errorText(new CloudError(st, code, 'x', ra === undefined ? {} : { retryAfter: ra }));
    expect(t(0, 'network')).toMatch(/недоступен/);
    expect(t(401, 'invalid_google_token')).toMatch(/Google не подтвердил/);
    expect(t(401, 'invalid_token')).toMatch(/войдите снова/);
    expect(t(503, 'google_unavailable')).toMatch(/до Google/);
    expect(t(429, 'rate_limited', 12)).toMatch(/через 12 с/);
    expect(t(429, 'rate_limited')).toMatch(/через … с/);
    expect(t(507, 'storage_full')).toMatch(/переполнено/);
    expect(t(500, 'internal')).toMatch(/HTTP 500/);
    expect(t(403, 'origin_not_allowed')).toMatch(/адреса страницы/);
    expect(t(400, 'bad_label')).toBe('ошибка облака: bad_label (HTTP 400)');
    expect(errorText(new Error('boom'))).toBe('ошибка облака: boom');
    expect(errorText('str')).toBe('ошибка облака: str');
    expect(new CloudError(507, 'storage_full', '').transient).toBe(true);
    expect(new CloudError(413, 'payload_too_large', '').transient).toBe(false);
  });

  it('ошибка не от сервера (хранилище слотов упало) — в состояние, без повторов', async () => {
    const a = device();
    await signIn(a, 'u-local-err');
    a.slots.read = async () => { throw new Error('IndexedDB сломалась'); };
    await a.sync.sync();
    expect(a.sync.status().error).toBe('ошибка облака: IndexedDB сломалась');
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
    expect(s.status()).toMatchObject({ error: expect.stringContaining('переполнено') });
    expect(timers.pending.size).toBe(1);
    s.dispose();
    expect(timers.pending.size).toBe(0);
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
