// Этап 67: связка облака с сохранениями порта (src/app/cloud-saves.ts) и загрузка Google Identity Services (src/platform/cloud/gis.ts)
// без браузера: слоты хранилища (save/saveNN.tsg) ↔ номер, метка — имя позиции (slotTitle), резерв — cloud-backup/saveNN.tsg;
// обёртка хранилища сообщает о записи слота (и только слота); разметка блока «Облачные сохранения» во всех состояниях (метки
// экранируются; почты и имени нет — их там неоткуда взять); скрипт Google — только по вызову, один раз, сбой — ошибка и повтор.
// Страница целиком — tests/e2e/cloud67-sync.spec.ts. Идёт без файлов игры (CI-набор).
import { describe, expect, it } from 'vitest';
import { memoryStore, sameContent } from '../src/platform/store.ts';
import { backupPath, cloudPanelHtml, notifyingStore, shortTime, slotOfPath, storeSlots } from '../src/app/cloud-saves.ts';
import type { CloudStatus } from '../src/platform/cloud/sync.ts';
import { initGis, loadGis, openGisWindow, type GisId } from '../src/platform/cloud/gis.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const base: CloudStatus = { signedIn: false, who: null, needLogin: false, busy: false, lastSync: null, error: null, retryAt: null, issues: [], backups: [] };
const noGis = { loading: false, error: null, shown: false };

describe('слоты порта для облака', () => {
  it('пути: save/saveNN.tsg ↔ номер; резерв — рядом; чужие пути — не слоты', () => {
    expect(slotOfPath('save/save00.tsg')).toBe(0);
    expect(slotOfPath('save/save09.tsg')).toBe(9);
    expect(slotOfPath('save/save10.tsg')).toBeNull();
    expect(slotOfPath('save/.gamesettings')).toBeNull();
    expect(backupPath(3)).toBe('cloud-backup/save03.tsg');
  });
  it('storeSlots: чтение, запись, метка — имя позиции из заголовка (пустое — нет метки), резерв', async () => {
    const st = memoryStore(), s = storeSlots(st);
    expect(s.count).toBe(10);
    const b = new Uint8Array(80); b.set(enc('Mission 3'));
    expect(await s.replace(2, undefined, b)).toEqual({ ok: true, now: b });
    expect(await st.get('save/save02.tsg')).toBe(b);
    // этап 74: «записать, если слот тот же» — не тот (или ждали пустой) — не пишет и отдаёт текущее
    const c = enc('cloud');
    expect(await s.replace(2, undefined, c)).toEqual({ ok: false, now: b });
    expect(await s.replace(2, enc('другое'), c)).toEqual({ ok: false, now: b });
    expect(await st.get('save/save02.tsg')).toBe(b);
    expect(await s.read(2)).toBe(b);
    expect(s.label(b)).toBe('Mission 3');
    expect(s.label(new Uint8Array(80))).toBeNull();
    await s.writeBackup(2, enc('old'));
    expect(await st.get('cloud-backup/save02.tsg')).toEqual(enc('old'));
  });
  it('putIf (этап 74): сравнение и запись неделимы — запись игры до неё видна (не пишет), после — ложится поверх', async () => {
    const st = memoryStore(), s = storeSlots(st), old = enc('старое'), game = enc('игрок'), cloud = enc('облако');
    await st.putMany([['save/save05.tsg', old]]);
    // игра записала раньше (её запрос создан первым) — replace видит свежее и не пишет
    const g1 = st.putMany([['save/save05.tsg', game]]);
    const r1 = s.replace(5, old, cloud);
    await g1;
    expect(await r1).toEqual({ ok: false, now: game });
    expect(await st.get('save/save05.tsg')).toBe(game);
    // replace раньше — игра пишет после него: свежее на месте, а облако знает, что записало (хэш базы — от облачного)
    await st.putMany([['save/save05.tsg', old]]);
    const r2 = s.replace(5, old, cloud);
    const g2 = st.putMany([['save/save05.tsg', game]]);
    expect(await r2).toEqual({ ok: true, now: cloud });
    await g2;
    expect(await st.get('save/save05.tsg')).toBe(game);
    // как IndexedDB-реализация (idb.ts — e2e cloud67): «нет файла» равно только «нет файла»
    expect(sameContent(undefined, undefined)).toBe(true);
    expect(sameContent(undefined, new Uint8Array(0))).toBe(false);
    expect(sameContent(enc('ab'), enc('ab'))).toBe(true);
    expect(sameContent(enc('ab'), enc('ac'))).toBe(false);
    expect(sameContent(enc('ab'), enc('abc'))).toBe(false);
  });
  it('notifyingStore: после записи слота — его номер; другие файлы (.gamesettings) — молча; чтение и мета — как были', async () => {
    const st = memoryStore(), got: number[] = [];
    const w = notifyingStore(st, n => got.push(n));
    await w.putMany([['save/save04.tsg', enc('a')], ['save/.gamesettings', enc('g')]]);
    expect(got).toEqual([4]);
    expect(await st.get('save/save04.tsg')).toEqual(enc('a'));
    expect(await w.get('save/.gamesettings')).toEqual(enc('g'));
    expect(w.kind).toBe(st.kind);
    await w.setMeta({ manifestId: 'm', status: {}, root: '', accepted: false });
    expect((await st.getMeta())?.manifestId).toBe('m');
  });
});

describe('блок «Облачные сохранения» (разметка)', () => {
  it('без входа: кнопка «Войти через Google»; загрузка (кнопка на месте, не нажимается); окно не дали открыть; сбой загрузки — ошибка, игра без облака', () => {
    expect(cloudPanelHtml(base, noGis)).toMatch(/data-act="signin">.*<span>Sign in with Google<\/span><\/button>/);
    expect(cloudPanelHtml(base, { ...noGis, loading: true })).toContain('loading Google sign-in');
    expect(cloudPanelHtml(base, { ...noGis, loading: true })).toContain('data-act="signin" aria-disabled="true"');
    expect(cloudPanelHtml(base, { ...noGis, blocked: true })).toContain('The browser blocked the Google window');
    const err = cloudPanelHtml(base, { ...noGis, error: 'нет <сети>' });
    expect(err).toContain('id="cloud-gis-error"');
    expect(err).toContain('нет &#60;сети&#62;');
    expect(err).toContain('data-act="signin"');
  });
  it('после 401 — «войдите снова»; ошибка входа без 401 — тоже видна', () => {
    expect(cloudPanelHtml({ ...base, needLogin: true, error: 'your sign-in has expired — please sign in again' }, noGis)).toMatch(/id="cloud-error">your sign-in has expired — please sign in again/);
    expect(cloudPanelHtml({ ...base, needLogin: true }, noGis)).toContain('please sign in again');
    expect(cloudPanelHtml({ ...base, error: 'Google did not confirm' }, noGis)).toContain('id="cloud-error">Google did not confirm');
  });
  it('вход выполнен: время синхронизации, ошибка, кнопки; конфликты, «удалён в облаке», слишком большой, повреждён в облаке, резервы', () => {
    const s: CloudStatus = { ...base, signedIn: true, lastSync: '2026-12-17T10:05:00.000Z', error: 'can’t reach the cloud server',
      issues: [
        { slot: 2, kind: 'conflict', local: { size: 2048, label: 'Mine <b>', savedAt: '2026-12-17T10:00:00.000Z' }, cloud: { slot: 2, size: 1000, version: 'v', label: null, updatedAt: '2026-12-17T09:00:00.000Z' } },
        { slot: 5, kind: 'deleted', local: { size: 10, label: 'Five', savedAt: null }, cloud: null },
        { slot: 7, kind: 'too_large', local: null, cloud: null },
        { slot: 8, kind: 'conflict', local: null, cloud: null },
        { slot: 9, kind: 'broken', local: { size: 2_663_479, label: 'Big', savedAt: null }, cloud: { slot: 9, size: 230_000, version: 'w', label: 'Big', updatedAt: '2026-12-17T09:00:00.000Z' } },
      ], backups: [{ slot: 2, savedAt: '2026-12-17T10:06:00.000Z' }] };
    const h = cloudPanelHtml(s, noGis);
    expect(h).toContain('<span id="cloud-state">signed in</span>');
    expect(h).toContain(`synced: ${shortTime(s.lastSync)}`);
    expect(h).toContain('id="cloud-error">can’t reach the cloud server');
    for (const a of ['sync', 'signout', 'delete']) expect(h).toContain(`data-act="${a}"`);
    expect(h).toContain('Delete account and cloud saves');
    expect(h).toContain('Slot 3: <b>conflict</b>');
    expect(h).toContain('“Mine &#60;b&#62;”, 2.0 KB');
    expect(h).toContain('“untitled”, 1000 B');
    expect(h).toContain('data-act="keep" data-slot="2">Keep mine');
    expect(h).toContain('data-act="take" data-slot="2">Use the cloud version');
    expect(h).toContain('Slot 6: <b>deleted from the cloud</b>');
    expect(h).toContain('data-act="keep" data-slot="5">Upload again');
    expect(h).toContain('Slot 8: too large for the cloud even when compressed');
    expect(h).toContain('Slot 10: <b>the cloud copy is damaged</b> (it cannot be unpacked); this device: “Big”, 2.5 MB');
    expect(h).toContain('data-act="keep" data-slot="9">Replace with mine');
    expect(h).toContain('This device: none; cloud: none');
    expect(h).toContain('data-act="backup" data-slot="2">slot 3');
    expect(cloudPanelHtml({ ...s, busy: true }, noGis)).toContain('syncing…');
    expect(cloudPanelHtml({ ...base, signedIn: true }, noGis)).toContain('synced: not yet');
    expect(cloudPanelHtml({ ...base, signedIn: true }, noGis)).not.toContain('cloud-issues');
  });
  it('время: местное «ГГГГ-ММ-ДД ЧЧ:ММ»; нет или битое — «неизвестно»', () => {
    const d = new Date(2026, 11, 7, 9, 5); // число: дата для примера
    expect(shortTime(d.toISOString())).toBe('2026-12-07 09:05');
    expect(shortTime(null)).toBe('unknown');
    expect(shortTime('x')).toBe('unknown');
  });
});

describe('Google Identity Services (gis.ts)', () => {
  function fakeDoc() {
    const scripts: { src: string; async: boolean; onload: (() => void) | null; onerror: (() => void) | null }[] = [];
    return { scripts, createElement: () => { const s = { src: '', async: false, onload: null, onerror: null }; scripts.push(s); return s as never; }, head: { append: () => {} } };
  }
  it('скрипт — только по вызову, один раз; готов — google.accounts.id; уже загружен — без нового скрипта', async () => {
    const doc = fakeDoc(), win: { google?: { accounts: { id: GisId } } } = {};
    const p1 = loadGis('https://gis.test/client', 1000, doc, win), p2 = loadGis('https://gis.test/client', 1000, doc, win);
    expect(doc.scripts.map(s => [s.src, s.async])).toEqual([['https://gis.test/client', true]]);
    const id: GisId = { initialize: () => {}, renderButton: () => {} };
    win.google = { accounts: { id } };
    doc.scripts[0].onload!();
    expect(await p1).toBe(id);
    expect(await p2).toBe(id);
    expect(await loadGis('https://gis.test/client', 1000, doc, win)).toBe(id);
    expect(doc.scripts.length).toBe(1);
  });
  it('сбой загрузки, скрипт без google.accounts.id, нет ответа — ошибка; следующий вызов грузит заново', async () => {
    const doc = fakeDoc(), win = {};
    const p = loadGis('u', 1000, doc, win);
    doc.scripts[0].onerror!();
    await expect(p).rejects.toThrow(/did not load/);
    const q = loadGis('u', 1000, doc, win);
    expect(doc.scripts.length).toBe(2);
    doc.scripts[1].onload!();
    await expect(q).rejects.toThrow(/google.accounts.id/);
    await expect(loadGis('u', 5, doc, win)).rejects.toThrow(/no response/);
  });
  it('initialize с Client ID, без автовхода; credential — в обработчик; пустой ответ — ничего', () => {
    const calls: unknown[] = [], got: string[] = [];
    let cb: ((r: { credential?: string }) => void) | null = null;
    const id: GisId = { initialize: o => { calls.push(o.client_id, o.auto_select); cb = o.callback; }, renderButton: () => {} };
    initGis(id, 'cid', c => got.push(c));
    expect(calls).toEqual(['cid', false]);
    cb!({ credential: 'jwt' }); cb!({});
    expect(got).toEqual(['jwt']);
  });
  it('замечание 72: окно — тем же щелчком: родная кнопка нарисована в скрытый блок и нажата синхронно; окно не дали; кнопки нет; window.open возвращён', () => {
    let inner: { click(): void } | null = null, cleared = 0;
    const box = { replaceChildren: () => { cleared++; inner = null; }, querySelector: () => inner } as never as HTMLElement;
    const opened: unknown[][] = [];
    let give: unknown = {};
    const win = { open: (...a: unknown[]) => { opened.push(a); return give; } } as never as { open: (...a: never[]) => unknown };
    const orig = win.open;
    const id: GisId = { initialize: () => {}, renderButton: (_e, o) => { expect(o.locale).toBe('en'); inner = { click: () => { win.open('gsi' as never); } }; } };
    expect(openGisWindow(id, box, win)).toBe('opened');
    give = null;
    expect(openGisWindow(id, box, win)).toBe('blocked');
    expect([opened, cleared, win.open === orig]).toEqual([[['gsi'], ['gsi']], 2, true]);
    expect(openGisWindow({ initialize: () => {}, renderButton: () => {} }, box, win)).toBe('no-button');
    // Google однажды перейдёт на окно браузера без window.open (FedCM) — это не «не дали»
    expect(openGisWindow({ ...id, renderButton: () => { inner = { click: () => {} }; } }, box, win)).toBe('opened');
    expect(() => openGisWindow({ ...id, renderButton: () => { inner = { click: () => { throw new Error('gsi'); } }; } }, box, win)).toThrow('gsi');
    expect(win.open === orig).toBe(true);
  });
});
