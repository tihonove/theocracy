// Этап 102: лаунчер без DOM — автомат главного блока (state.ts), адреса первой страницы и «Играть» (route.ts), тексты
// (text.ts). Идёт без файлов игры (CI-набор).
import { describe, expect, it } from 'vitest';
import { continueOf, initialState, primaryOf, progressFraction, reduce, type LauncherEvent, type LauncherState } from '../src/app/launcher/state.ts';
import { cleanTitle, continueSlot, exitToLauncher, LAB_PARAMS, LAUNCHER_HREF, LAUNCHER_KEYS, loadSlotOf, playHref, readLastSlot, routeOf, trackLastSlot, writeLastSlot, type Kv } from '../src/app/launcher/route.ts';
import { t, TEXT } from '../src/app/launcher/text.ts';
import { reportHtml } from '../src/lab/boot.ts';
import { count } from '../src/platform/count.ts';
import { slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';

const run = (s: LauncherState, ...es: LauncherEvent[]) => es.reduce(reduce, s);
const F = (ok: number, total = 600, differs = 0) => ({ ok, total, missing: total - ok, differs });
const done = (o: Partial<Extract<LauncherEvent, { type: 'import-done' }>>): LauncherEvent =>
  ({ type: 'import-done', files: F(600), complete: true, found: true, quota: false, detail: '', videosCopying: false, ...o });

describe('автомат главного блока (state.ts)', () => {
  it('файлы с сервера: проверка → сразу «готово», импорта не бывает', () => {
    const s0 = initialState('server');
    expect(s0.phase).toBe('checking');
    expect(primaryOf(s0)).toBeNull();
    const s = run(s0, { type: 'opened', ready: false, files: F(600) });
    expect(s.phase).toBe('ready');
    expect(primaryOf(s)).toBe('play');
    expect(run(s, { type: 'import-start' }).phase).toBe('ready');
    expect(run(s, { type: 'forgot', files: null }).phase).toBe('ready');
  });
  it('принеси свои: нет файлов → импорт (ход) → готово', () => {
    let s = run(initialState('user'), { type: 'opened', ready: false, files: F(0) });
    expect(s.phase).toBe('need-files');
    expect(primaryOf(s)).toBe('bring');
    s = run(s, { type: 'import-start' });
    expect(s.phase).toBe('importing');
    expect(primaryOf(s)).toBeNull();
    expect(s.progress).toEqual({ step: 'read' });
    s = run(s, { type: 'import-progress', progress: { step: 'game', done: 150, total: 600 } });
    expect(progressFraction(s.progress)).toBe(0.25);
    expect(run(s, { type: 'import-start' })).toBe(s); // второй импорт поверх идущего — нет
    s = run(s, done({}));
    expect(s.phase).toBe('ready');
    expect(s.files).toEqual(F(600));
  });
  it('ролики копируются из выбранного — «готово» только после копирования', () => {
    let s = run(initialState('user'), { type: 'opened', ready: false, files: F(0) }, { type: 'import-start' }, done({ videosCopying: true }));
    expect(s.phase).toBe('importing');
    expect(s.progress?.step).toBe('videos');
    s = run(s, { type: 'videos-copied' });
    expect(s.phase).toBe('ready');
  });
  it('ошибки: не те файлы, не хватает, место, хранилище, прочее; «ещё раз» — к выбору файлов', () => {
    const base = run(initialState('user'), { type: 'opened', ready: false, files: F(0) }, { type: 'import-start' });
    expect(run(base, done({ complete: false, found: false, files: F(0) })).error?.kind).toBe('not-game');
    const inc = run(base, done({ complete: false, files: F(560) }));
    expect(inc.error?.kind).toBe('incomplete');
    expect(inc.files?.missing).toBe(40);
    expect(primaryOf(inc)).toBe('bring');
    expect(run(base, done({ complete: false, found: false, files: null, quota: true })).error?.kind).toBe('quota');
    expect(run(base, { type: 'import-failed', detail: 'x', quota: false }).error).toEqual({ kind: 'other', detail: 'x' });
    expect(run(base, { type: 'import-failed', detail: 'x', quota: true }).error?.kind).toBe('quota');
    expect(run(inc, { type: 'retry' }).phase).toBe('need-files');
    const st = run(initialState('user'), { type: 'storage-failed', detail: 'нет IndexedDB' });
    expect(st.phase).toBe('error');
    expect(primaryOf(st)).toBeNull(); // принести некуда
    expect(run(st, { type: 'retry' })).toBe(st);
  });
  it('«забыть файлы» — снова нет файлов; файлы уже есть — сразу готово', () => {
    const r = run(initialState('user'), { type: 'opened', ready: true, files: F(600) });
    expect(r.phase).toBe('ready');
    expect(run(r, { type: 'forgot', files: F(0) }).phase).toBe('need-files');
  });
  it('«Продолжить» — только в «готово» и при непустом слоте', () => {
    const slots = [null, 'Mission 3', null, null, null, null, null, null, null, null];
    const r = run(initialState('server'), { type: 'opened', ready: true, files: null }, { type: 'slots', slots, last: 1 });
    expect(continueOf(r)).toEqual({ slot: 1, title: 'Mission 3' });
    expect(continueOf(run(r, { type: 'slots', slots, last: null }))).toBeNull();
    expect(continueOf(run(initialState('user'), { type: 'slots', slots, last: 1 }))).toBeNull();
    expect(progressFraction(null)).toBeNull();
    expect(progressFraction({ step: 'expand' })).toBeNull();
  });
});

describe('первая страница и «Играть» (route.ts)', () => {
  it('без параметров — лаунчер; параметры лаборатории или ?lab — лаборатория (если есть в сборке); прочие — play.html', () => {
    expect(routeOf('', true)).toEqual({ kind: 'launcher' });
    expect(routeOf('?lang=en&demo=importing', true)).toEqual({ kind: 'launcher' });
    expect(routeOf('?lab', true)).toEqual({ kind: 'lab' });
    for (const k of LAB_PARAMS) expect(routeOf(`?${k}=x`, true), k).toEqual({ kind: 'lab' });
    expect(routeOf('?view=table&state=init', true)).toEqual({ kind: 'lab' });
    expect(routeOf('?classic', true)).toEqual({ kind: 'redirect', to: 'play.html?classic' });
    expect(routeOf('?mute&web', true)).toEqual({ kind: 'redirect', to: 'play.html?mute&web' });
    // Pages: лаборатории нет — всё с параметрами (и её параметры) — на страницу игры
    expect(routeOf('?classic&novideo', false)).toEqual({ kind: 'redirect', to: 'play.html?classic&novideo' });
    expect(routeOf('?modules=ai=stub', false)).toEqual({ kind: 'redirect', to: 'play.html?modules=ai=stub' });
    expect(routeOf('?lab', false)).toEqual({ kind: 'redirect', to: 'play.html?lab' });
    expect(routeOf('', false)).toEqual({ kind: 'launcher' });
  });
  it('адрес «Играть»: режим — только не по умолчанию, без звука, слот 1…10', () => {
    expect(playHref({ mode: 'web', defaultMode: 'web', mute: false })).toBe('play.html');
    expect(playHref({ mode: 'classic', defaultMode: 'web', mute: true })).toBe('play.html?classic&mute');
    expect(playHref({ mode: 'web', defaultMode: 'classic', mute: false, slot: 0 })).toBe('play.html?web&load=1');
    expect(playHref({ mode: 'web', defaultMode: 'web', mute: false, slot: 9 })).toBe('play.html?load=10');
    expect(loadSlotOf('?load=1', 10)).toBe(0);
    expect(loadSlotOf('?mute&load=10', 10)).toBe(9);
    for (const q of ['', '?load', '?load=0', '?load=11', '?load=x', '?load=-1']) expect(loadSlotOf(q, 10), q).toBeNull();
  });
  it('последний слот: запоминается страницей игры при записи слота; «продолжить» — он или последний непустой', async () => {
    const m = new Map<string, string>();
    const kv: Kv = { get: k => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } };
    expect(readLastSlot(kv, 10)).toBeNull();
    const store = trackLastSlot(memoryStore(), kv);
    await store.putMany([['.gamesettings', new Uint8Array(1)]]);
    expect(readLastSlot(kv, 10)).toBeNull();
    await store.putMany([[slotPath(7), new Uint8Array([65])]]);
    expect(readLastSlot(kv, 10)).toBe(7);
    expect(await store.get(slotPath(7))).toEqual(new Uint8Array([65]));
    writeLastSlot(kv, 3);
    expect(readLastSlot(kv, 10)).toBe(3);
    m.set('theocracy.lastSlot', 'мусор');
    expect(readLastSlot(kv, 10)).toBeNull();
    const titles = [null, 'a', null, 'b', null, null, null, null, null, null];
    expect(continueSlot(titles, 1)).toBe(1);
    expect(continueSlot(titles, 2)).toBe(3); // последний записанный пуст — последний непустой
    expect(continueSlot(titles, null)).toBe(3);
    expect(continueSlot(new Array(10).fill(null), 0)).toBeNull();
    expect(cleanTitle(' Mission 3 ')).toBe('Mission 3');
    expect(cleanTitle('\u0001\u0002x')).toBe('');
  });
});

describe('Exit стартового экрана игры → лаунчер (замечание 67)', () => {
  it('адрес относительный — корень сайта и под подпутём Pages', () => {
    expect(new URL(LAUNCHER_HREF, 'https://x.test/theocracy/play.html?classic&mute').href).toBe('https://x.test/theocracy/');
    expect(new URL(LAUNCHER_HREF, 'http://localhost:5180/play.html').href).toBe('http://localhost:5180/');
    expect(routeOf('', true)).toEqual({ kind: 'launcher' });
  });
  it('уходит после начатых записей и один раз; после возврата «Назад» работает снова; отказ очереди не держит', async () => {
    const went: string[] = [];
    let done!: () => void;
    let wait: Promise<unknown> = new Promise<void>(r => { done = r; });
    const exit = exitToLauncher(() => wait, h => went.push(h));
    exit(); exit();
    await Promise.resolve();
    expect(went).toEqual([]); // запись сохранения ещё идёт
    done(); await new Promise(r => setTimeout(r, 0));
    expect(went).toEqual([LAUNCHER_HREF]);
    wait = Promise.reject(new Error('хранилище отказало'));
    exit(); await new Promise(r => setTimeout(r, 0));
    expect(went).toEqual([LAUNCHER_HREF, LAUNCHER_HREF]);
  });
});

describe('тексты (text.ts)', () => {
  it('без пустых строк и без кириллицы; подстановки', () => {
    for (const [k, s] of Object.entries(TEXT)) { expect(s.trim(), k).not.toBe(''); expect(s, k).not.toMatch(/[\u0400-\u04FF]/); }
    expect(t('imp.count', { done: 3, total: 10 })).toBe('3 of 10');
  });
  it('этап 106: форма слова по числу — 1 и много', () => {
    expect([0, 1, 2].map(n => t('music.last', { n }))).toEqual(['last import: 0 tracks added', 'last import: 1 track added', 'last import: 2 tracks added']);
    expect([1, 2].map(n => t('files.count', { n, size: '1 KB' }))).toEqual(['1 file, 1 KB', '2 files, 1 KB']);
    expect([1, 2].map(n => t('files.differs', { n }))).toEqual(['different version: 1 file differs', 'different version: 2 files differ']);
    expect(t('files.n', { n: 1 })).toBe('1 file');
    expect(t('files.local', { n: 1, size: '1 KB' })).toBe('local copy: 1 KB, 1 file');
    expect([1, 2].map(n => count(n, 'track'))).toEqual(['1 track', '2 tracks']);
    // экран импорта (lab/boot.ts reportHtml)
    const g = { total: 1, ok: 1, missing: [], mismatched: [] };
    const last = (uploaded: number, matched: number, caseFixed: number) => reportHtml({ root: '', uploaded, matched, caseFixed, ignored: 0, errors: [], required: g, other: g, complete: true, exact: true, differs: [], origin: '' }).split(', ignored')[0];
    expect(last(5, 3, 2)).toBe('<p>last import: 3 of 5 files were game files (letter case fixed in 2 names)');
    expect(last(5, 1, 1)).toBe('<p>last import: 1 of 5 files was a game file (letter case fixed in 1 name)');
    expect(last(1, 1, 0)).toBe('<p>last import: 1 of 1 file was a game file');
  });
  it('этап 106: сайт только на английском — ?lang=ru старых ссылок открывает лаунчер, прочие параметры целы; языка в настройках нет', () => {
    expect(routeOf('?lang=ru', false)).toEqual({ kind: 'launcher' });
    expect(routeOf('?lang=ru&load=3', false)).toEqual({ kind: 'redirect', to: 'play.html?lang=ru&load=3' });
    expect(Object.values(LAUNCHER_KEYS)).not.toContain('theocracy.lang');
  });
});
