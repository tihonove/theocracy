// Этап 67 (критерии 1–4): облачные сохранения на /play.html — свой конфиг playwright.cloud67.config.ts (дев-сервер 5230, сервер
// облака этапа 65 на 5192 с базой в памяти, подставной «Google» tests/lib/test-idp.ts на 5193).
// Скрипт и окно Google Identity Services — подделка (helpers/gis.ts): проходит настоящий путь кода (ленивая загрузка скрипта,
// initialize, renderButton, один щелчок → окно → ID-токен, вход, сверка).
//  - без входа: ни одного запроса к облаку и к Google (открытие страницы, окно Load), кнопка «Sign in with Google»;
//  - два «устройства» (два контекста браузера — свои IndexedDB и localStorage): вошёл на первом, сохранил в игре → slot в облаке
//    с меткой; на втором вошёл тем же аккаунтом → сохранение в окне Load и загружается; перезагрузка не разлогинивает и не грузит
//    скрипт Google; выход — токен отозван, сохранения на месте;
//  - веб-режим: вход, удаление аккаунта (с подтверждением) — слоты на сервере удалены, локальные на месте;
//  - замечания 72, 73 (этап 102): вход из полосы под кадром одним щелчком, кто вошёл и состояние — там же, выход; медленный
//    скрипт; браузер не дал окно → следующий щелчок открывает; GIS без кнопки в странице → родная кнопка Google;
//  - сбой загрузки скрипта Google — сообщение, игра идёт;
//  - конфликт через интерфейс: обе кнопки, «взять из облака» (резерв скачивается файлом) и «оставить мою»;
//  - сервер облака лежит при открытии страницы с входом — игра стартует и играется, ошибка в блоке; поднялся — «Синхронизировать»;
//  - настоящее большое сохранение человека (work/human-saves/save01.tsg, 2,66 МБ > предела сервера 2 МБ; нет каталога — пропуск):
//    «свой .tsg в слот» на первом устройстве → уходит сжатым → на втором в окне Load и загружается.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { E2E_WHO, fakeGoogle, GIS, googleSignIn } from './helpers/gis.ts';
import { settled } from './helpers/wait.ts';

const API = 'http://localhost:5192', IDP = 'http://127.0.0.1:5193';

type Status = { signedIn: boolean; needLogin: boolean; busy: boolean; lastSync: string | null; error: string | null; issues: unknown[] };
type Theo = { __theo: { cloud(): Status; cloudIdle(): Promise<void>; slot(i: number): Promise<string | null>; settled(): Promise<void> } };

/** «Устройство»: свой контекст браузера; запросы страницы — в список; скрипт Google — заглушка (helpers/gis.ts). */
async function device(browser: Browser, sub: string, gis: Parameters<typeof fakeGoogle>[3] = {}) {
  const ctx: BrowserContext = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  const urls: string[] = [], errors: string[] = [];
  await fakeGoogle(ctx, IDP, sub, gis);
  const page = await ctx.newPage();
  page.on('request', r => urls.push(r.url()));
  page.on('pageerror', e => errors.push(String(e)));
  return { ctx, page, urls, errors };
}
const external = (urls: string[]) => urls.filter(u => u.startsWith(API) || u.startsWith(IDP) || u.includes('accounts.google.com') || u.includes('tihonove.dev'));

async function open(page: Page, q: string) {
  await page.goto(`/play.html${q}`);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
}
const cloud = (page: Page) => page.evaluate(() => (window as never as Theo).__theo.cloud());
const idle = (page: Page) => page.evaluate(() => (window as never as Theo).__theo.cloudIdle());

async function signIn(page: Page) {
  const btn = page.locator('#cloud button[data-act="signin"]');
  await btn.scrollIntoViewIfNeeded();
  await expect(btn).toHaveText('Sign in with Google');
  await googleSignIn(page, '#cloud button[data-act="signin"]'); // замечание 72: один щелчок — окно Google
  await expect(page.locator('#cloud')).toHaveAttribute('data-signed-in', 'true');
  await expect(page.locator('#cloud-state')).toHaveText('signed in');
  await idle(page);
  await expect(page.locator('#cloud-sync')).toContainText('synced: 20');
}

async function at(page: Page, x: number, y: number) {
  await page.evaluate(() => window.scrollTo(0, 0)); // этап 102: «Войти» — в плите под кадром, щелчок по ней прокручивает страницу; к кадру возвращаемся, как игрок
  const b = (await page.locator('#screen').boundingBox())!;
  return { px: b.x + (x + 0.5) * b.width / 800, py: b.y + (y + 0.5) * b.height / 600 }; // число: кадр 800×600 (классика)
}
async function clickAt(page: Page, x: number, y: number) {
  const { px, py } = await at(page, x, y);
  await page.mouse.move(px, py); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
}
const screen = (page: Page) => page.locator('#state');

/** Классика: Prophecy → Ok → провинция → Escape → Realm → Save → slot 4 → Ok. → имя позиции. */
async function saveSlot4(page: Page): Promise<string> {
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  await clickAt(page, 120, 13); // Save
  await expect(screen(page)).toHaveAttribute('data-screen', 'save');
  await settled(page);
  await clickAt(page, 400, 156 + 31 * 3); // слот 4 → окно имени
  const name = await page.evaluate(() => (window as never as { theo: { shell: { saveName: string } } }).theo.shell.saveName);
  await clickAt(page, 364, 330); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await settled(page);
  return name;
}

const token = async (page: Page) => (JSON.parse((await page.evaluate(() => localStorage.getItem('theocracy.cloud.session')))!) as { token: string }).token;
const api = (path: string, tok: string, method = 'GET') => fetch(`${API}${path}`, { method, headers: { Authorization: `Bearer ${tok}` } });

test('без входа: ни одного запроса к облаку и к Google (открытие, окно Load); кнопка «Sign in with Google» (?classic и веб)', async ({ browser }) => {
  for (const q of ['?classic', '']) {
    const d = await device(browser, 'e2e-nologin');
    await open(d.page, q);
    await expect(d.page.locator('#cloud')).toBeVisible();
    await expect(d.page.locator('#cloud button[data-act="signin"]')).toHaveText('Sign in with Google');
    if (q) { await clickAt(d.page, 43, 291); await expect(screen(d.page)).toHaveAttribute('data-screen', 'load'); } // Load — сверки нет без входа
    await d.page.waitForTimeout(1500); // число: мс — дать дойти поздним запросам, если бы они были
    expect(external(d.urls)).toEqual([]);
    expect(await cloud(d.page)).toMatchObject({ signedIn: false, error: null });
    expect(await d.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('theocracy.cloud')))).toEqual([]);
    expect(d.errors).toEqual([]);
    await d.ctx.close();
  }
});

test('два устройства: сохранил на первом → на втором в окне Load и загружается; перезагрузка не разлогинивает; выход', async ({ browser }) => {
  test.setTimeout(360_000);
  const sub = `e2e-two-${Date.now()}`;
  const a = await device(browser, sub), b = await device(browser, sub);
  // устройство A: вход, сохранение в игре → облако
  await open(a.page, '?classic');
  await signIn(a.page);
  expect(a.urls.filter(u => u.startsWith(GIS)).length).toBe(1); // скрипт Google — по нажатию, один раз
  const name = await saveSlot4(a.page);
  await idle(a.page);
  const st = await cloud(a.page);
  expect(st).toMatchObject({ signedIn: true, error: null, issues: [] });
  const slotA = await a.page.evaluate(() => (window as never as Theo).__theo.slot(3));
  expect(slotA).not.toBeNull();
  const listed = await (await api('/v1/slots', await token(a.page))).json() as { slots: { slot: number; label: string; size: number }[] };
  expect(listed.slots).toEqual([expect.objectContaining({ slot: 3, label: name })]);
  // устройство B: пусто → вход тем же аккаунтом → slot 4 скачан, в окне Load, загружается
  await open(b.page, '?classic');
  expect(await b.page.evaluate(() => (window as never as Theo).__theo.slot(3))).toBeNull();
  await signIn(b.page);
  expect(await b.page.evaluate(() => (window as never as Theo).__theo.slot(3))).toBe(slotA);
  await clickAt(b.page, 43, 291); // Load
  await expect(screen(b.page)).toHaveAttribute('data-screen', 'load');
  await settled(b.page);
  const slots = await b.page.evaluate(() => (window as never as { theo: { shell: { slots: (string | null)[] } } }).theo.shell.slots);
  expect(slots[3]).toBe(name);
  await clickAt(b.page, 400, 156 + 31 * 3); // слот 4
  await expect(screen(b.page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  // перезагрузка: вход на месте без нажатий и без скрипта Google; сверка при открытии страницы
  const before = b.urls.length;
  await b.page.reload();
  await expect(screen(b.page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await expect(b.page.locator('#cloud')).toHaveAttribute('data-signed-in', 'true');
  await idle(b.page);
  const after = b.urls.slice(before);
  expect(after.filter(u => u.startsWith(GIS))).toEqual([]);
  expect(after.filter(u => u.startsWith(`${API}/v1/slots`)).length).toBeGreaterThan(0);
  // выход: токен отозван, сохранения на месте, снова кнопка входа
  const t = await token(b.page);
  b.page.on('dialog', d => void d.dismiss());
  await b.page.locator('#cloud button[data-act="signout"]').click();
  await expect(b.page.locator('#cloud')).toHaveAttribute('data-signed-in', 'false');
  await expect(b.page.locator('#cloud button[data-act="signin"]')).toBeVisible();
  expect((await api('/v1/me', t)).status).toBe(401);
  expect(await b.page.evaluate(() => (window as never as Theo).__theo.slot(3))).toBe(slotA);
  expect(await b.page.evaluate(() => localStorage.getItem('theocracy.cloud.session'))).toBeNull();
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.ctx.close(); await b.ctx.close();
});

test('веб-режим: вход; удаление аккаунта с подтверждением — слоты на сервере удалены, локальные на месте', async ({ browser }) => {
  const sub = `e2e-web-${Date.now()}`;
  const d = await device(browser, sub);
  await d.page.goto('/play.html');
  await expect(screen(d.page)).toHaveAttribute('data-mode', 'web', { timeout: 90_000 });
  await expect(screen(d.page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await signIn(d.page);
  const t = await token(d.page);
  // запись слота в хранилище сохранений страницы (как сохранение в игре: та же обёртка) → уходит в облако
  await d.page.evaluate(async () => {
    const theo = (window as never as { theo: { saves: { putMany(f: [string, Uint8Array][]): Promise<void> } } }).theo;
    await theo.saves.putMany([['save/save01.tsg', new TextEncoder().encode('web-mode save')]]);
  });
  await idle(d.page);
  const listed = await (await api('/v1/slots', t)).json() as { slots: { slot: number }[] };
  expect(listed.slots.map(x => x.slot)).toEqual([1]);
  // отказ в подтверждении — ничего не удалено
  d.page.once('dialog', x => void x.dismiss());
  await d.page.locator('#cloud button[data-act="delete"]').click();
  await idle(d.page);
  await expect(d.page.locator('#cloud')).toHaveAttribute('data-signed-in', 'true');
  let asked = '';
  d.page.once('dialog', x => { asked = x.message(); void x.accept(); });
  await d.page.locator('#cloud button[data-act="delete"]').click();
  await expect(d.page.locator('#cloud')).toHaveAttribute('data-signed-in', 'false');
  expect(asked).toContain('cannot be undone');
  expect((await api('/v1/me', t)).status).toBe(401);
  expect(await d.page.evaluate(() => (window as never as Theo).__theo.slot(1))).not.toBeNull(); // локальное — на месте
  expect(d.errors).toEqual([]);
  await d.ctx.close();
});

test('скрипт Google не загрузился: сообщение, игра идёт; кнопка входа снова доступна', async ({ browser }) => {
  const d = await device(browser, 'e2e-fail', { mode: 'fail' });
  await open(d.page, '?classic');
  await d.page.locator('#cloud button[data-act="signin"]').click();
  await expect(d.page.locator('#cloud-gis-error')).toContainText('ould not load Google sign-in');
  await expect(d.page.locator('#cloud button[data-act="signin"]')).toBeVisible();
  await expect(d.page.locator('#account .acc-text')).toHaveAttribute('data-kind', 'gis-error');
  await clickAt(d.page, 60, 261); // Prophecy — игра отвечает
  await expect(screen(d.page)).toHaveAttribute('data-screen', 'intro');
  expect(d.errors).toEqual([]);
  await d.ctx.close();
});

test('полоса под кадром: не вошли → один щелчок → окно Google → кто вошёл и что синхронизировано → «Выйти» → снова одним щелчком', async ({ browser }) => {
  const d = await device(browser, `e2e-line-${Date.now()}`, { delayMs: 1500 }); // число: мс — медленный скрипт Google
  await open(d.page, '?classic');
  const line = d.page.locator('#bar #account'), kind = line.locator('.acc-text');
  await expect(kind).toHaveAttribute('data-kind', 'out');
  await expect(line).toContainText('Not signed in');
  const box = await line.boundingBox();
  const popup = d.page.waitForEvent('popup');
  await line.locator('button[data-act="signin"]').click();
  await expect(kind).toHaveAttribute('data-kind', 'loading');
  await expect(line.locator('button[data-act="signin"]')).toHaveAttribute('aria-disabled', 'true');
  await (await popup).locator('#pick').click();
  await expect(line).toHaveAttribute('data-signed-in', 'true');
  await expect(line.locator('.acc-who')).toHaveText(E2E_WHO);
  await expect(kind).toHaveAttribute('data-kind', /never|synced/); // сверка прошла
  await idle(d.page);
  await expect(line.locator('.acc-state')).toContainText('saves synced · 20');
  await d.page.evaluate(() => window.scrollTo(0, 0));
  const top = await d.page.locator('#account').evaluate(e => e.getBoundingClientRect().height);
  expect(top).toBe(box!.height); // раскладка не прыгает
  // почта — только в этом браузере: ни в одном запросе, кроме окна Google
  expect(d.urls.filter(u => u.includes('example.com'))).toEqual([]);
  await d.page.reload();
  await expect(d.page.locator('.acc-who')).toHaveText(E2E_WHO, { timeout: 90_000 });
  // закрыл окно, не войдя, — следующий щелчок снова открывает окно (скрипт уже есть)
  await line.locator('button[data-act="signout"]').click();
  await expect(kind).toHaveAttribute('data-kind', 'out');
  expect(await d.page.evaluate(() => localStorage.getItem('theocracy.cloud.session'))).toBeNull();
  for (let i = 0; i < 2; i++) {
    const p = d.page.waitForEvent('popup');
    await line.locator('button[data-act="signin"]').click();
    await (await p).close();
  }
  expect(await d.page.evaluate(() => (window as never as { __gisInits: number }).__gisInits)).toBe(1);
  await googleSignIn(d.page, '#account button[data-act="signin"]');
  await expect(line).toHaveAttribute('data-signed-in', 'true');
  expect(d.errors).toEqual([]);
  await d.ctx.close();
});

test('запасные пути входа: браузер не дал окно → сообщение, следующий щелчок открывает; GIS без своей кнопки в странице → родная кнопка', async ({ browser }) => {
  const d = await device(browser, `e2e-block-${Date.now()}`);
  await d.ctx.addInitScript(() => { const open = window.open; let n = 0; window.open = (...a) => (n++ ? open.apply(window, a) : null); });
  await open(d.page, '?classic');
  await d.page.locator('#account button[data-act="signin"]').click();
  await expect(d.page.locator('#account .acc-text')).toHaveAttribute('data-kind', 'gis-blocked');
  await googleSignIn(d.page, '#account button[data-act="signin"]');
  await expect(d.page.locator('#account')).toHaveAttribute('data-signed-in', 'true');
  await d.ctx.close();
  const n = await device(browser, `e2e-native-${Date.now()}`, { mode: 'native' });
  await open(n.page, '?classic');
  await n.page.locator('#account button[data-act="signin"]').click();
  await expect(n.page.locator('#account .acc-text')).toHaveAttribute('data-kind', 'gis-press');
  await googleSignIn(n.page, '#gis-native');
  await expect(n.page.locator('#account')).toHaveAttribute('data-signed-in', 'true');
  await expect(n.page.locator('#cloud-gis')).toBeHidden();
  expect([...d.errors, ...n.errors]).toEqual([]);
  await n.ctx.close();
});

const b64 = (s: string) => Buffer.from(s).toString('base64');
const putSlot = (page: Page, n: number, text: string) => page.evaluate(async ([n, text]) => {
  const theo = (window as never as { theo: { saves: { putMany(f: [string, Uint8Array][]): Promise<void> } } }).theo;
  await theo.saves.putMany([[`save/save${String(n).padStart(2, '0')}.tsg`, new TextEncoder().encode(text)]]);
}, [n, text] as const);
/** «Другое устройство» пишет слот прямо в API (If-Match — текущая версия облака). */
async function otherDevice(tok: string, n: number, text: string) {
  const list = await (await api('/v1/slots', tok)).json() as { slots: { slot: number; version: string }[] };
  const v = list.slots.find(s => s.slot === n)!.version;
  const r = await fetch(`${API}/v1/slots/${n}`, { method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'If-Match': `"${v}"` }, body: text });
  expect(r.status).toBe(200);
}

test('конфликт в интерфейсе: обе версии видны; «Use the cloud version» (резерв скачивается) и «Keep mine» — ничего не теряется', async ({ browser }) => {
  const d = await device(browser, `e2e-conflict-${Date.now()}`);
  await open(d.page, '?classic');
  await signIn(d.page);
  const t = await token(d.page);
  await putSlot(d.page, 2, 'v1 local'); await idle(d.page);
  // развилка 1: облако изменилось на «другом устройстве», здесь — тоже → конфликт; «Use the cloud version»
  await otherDevice(t, 2, 'v2 cloud');
  await putSlot(d.page, 2, 'v3 mine'); await idle(d.page);
  const li = d.page.locator('#cloud-issues li.cloud-conflict[data-slot="2"]');
  await expect(li).toContainText('conflict');
  await expect(li.locator('button[data-act="keep"]')).toHaveText('Keep mine');
  await expect(li.locator('button[data-act="take"]')).toHaveText('Use the cloud version');
  await li.locator('button[data-act="take"]').click(); await idle(d.page);
  await expect(li).toHaveCount(0);
  expect(await d.page.evaluate(() => (window as never as Theo).__theo.slot(2))).toBe(b64('v2 cloud'));
  const dl = d.page.waitForEvent('download');
  await d.page.locator('#cloud-backups button[data-act="backup"][data-slot="2"]').click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('save02-backup.tsg');
  expect(readFileSync((await file.path())!, 'utf8')).toBe('v3 mine'); // проигравшая копия — в резерве
  // развилка 2: снова обе правки → «Keep mine» — в облаке моя версия
  await otherDevice(t, 2, 'v4 cloud');
  await putSlot(d.page, 2, 'v5 mine'); await idle(d.page);
  await expect(li).toHaveCount(1);
  await li.locator('button[data-act="keep"]').click(); await idle(d.page);
  await expect(li).toHaveCount(0);
  expect(gunzipSync(Buffer.from(await (await api('/v1/slots/2', t)).arrayBuffer())).toString()).toBe('v5 mine'); // в облаке — gzip
  expect(await cloud(d.page)).toMatchObject({ signedIn: true, error: null, issues: [] });
  expect(d.errors).toEqual([]);
  await d.ctx.close();
});

test('сервер облака недоступен при открытии страницы с входом: игра стартует и играется, в блоке ошибка; сервер вернулся — «Синхронизировать»', async ({ browser }) => {
  const d = await device(browser, `e2e-down-${Date.now()}`);
  await open(d.page, '?classic');
  await signIn(d.page);
  await d.ctx.route(`${API}/**`, r => r.abort('connectionrefused')); // «сервер лежит»
  await d.page.reload();
  await expect(screen(d.page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await idle(d.page);
  await expect(d.page.locator('#cloud')).toHaveAttribute('data-signed-in', 'true'); // вход не теряется из-за сбоя
  await expect(d.page.locator('#cloud-error')).toContainText('can’t reach the cloud server');
  await clickAt(d.page, 60, 261); // Prophecy — игра отвечает
  await expect(screen(d.page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(d.page, 464, 537); // Ok → провинция
  await expect(screen(d.page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await d.ctx.unroute(`${API}/**`); // сервер вернулся
  await d.page.locator('#cloud button[data-act="sync"]').click();
  await idle(d.page);
  await expect(d.page.locator('#cloud-error')).toHaveCount(0);
  expect(await cloud(d.page)).toMatchObject({ signedIn: true, error: null });
  expect(d.errors).toEqual([]);
  await d.ctx.close();
});

const HUMAN_SAVE = '/home/vscode/workspace/theocracy/work/human-saves/save01.tsg';
test('настоящее сохранение 2,66 МБ (больше предела сервера): «свой .tsg в слот» → в облако сжатым → на втором устройстве в Load и загружается', async ({ browser }) => {
  test.skip(!existsSync(HUMAN_SAVE), 'нет work/human-saves (файлы человека не в git)');
  test.setTimeout(360_000);
  const file = readFileSync(HUMAN_SAVE);
  expect(file.length).toBeGreaterThan(2 * 1024 * 1024); // число: предел слота сервера (api.md §6)
  const title = file.subarray(0, 64).toString('latin1').replace(/\0.*$/s, ''); // число: TITLE_SIZE .tsg
  const sub = `e2e-big-${Date.now()}`;
  const a = await device(browser, sub), b = await device(browser, sub);
  await open(a.page, '?classic');
  await signIn(a.page);
  await a.page.locator('#open-slot').selectOption({ value: '1' }); // слот 2 (подпись «2»)
  await a.page.locator('#open-tsg').setInputFiles(HUMAN_SAVE);
  await expect(a.page.locator('#open-status')).toContainText('→ slot 2');
  await idle(a.page);
  expect(await cloud(a.page)).toMatchObject({ signedIn: true, error: null, issues: [] });
  const t = await token(a.page);
  const listed = await (await api('/v1/slots', t)).json() as { slots: { slot: number; size: number; label: string }[] };
  expect(listed.slots).toEqual([expect.objectContaining({ slot: 1, label: title })]);
  expect(listed.slots[0].size).toBeLessThan(2 * 1024 * 1024); // число: предел слота сервера
  const stored = Buffer.from(await (await api('/v1/slots/1', t)).arrayBuffer());
  expect([stored[0], stored[1]]).toEqual([0x1f, 0x8b]); // число: сигнатура gzip
  expect(gunzipSync(stored).equals(file)).toBe(true);
  await open(b.page, '?classic');
  await signIn(b.page);
  expect(await b.page.evaluate(() => (window as never as Theo).__theo.slot(1))).toBe(file.toString('base64')); // байт в байт
  await clickAt(b.page, 43, 291); // Load
  await expect(screen(b.page)).toHaveAttribute('data-screen', 'load');
  await settled(b.page);
  const slots = await b.page.evaluate(() => (window as never as { theo: { shell: { slots: (string | null)[] } } }).theo.shell.slots);
  expect(slots[1]).toBe(title);
  await clickAt(b.page, 400, 156 + 31 * 1); // слот 2
  await expect(screen(b.page)).toHaveAttribute('data-screen', 'realm', { timeout: 120_000 });
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.ctx.close(); await b.ctx.close();
});

// Этап 74: «записать, если слот тот же» в IndexedDB (idb.ts putIf) — get → сравнить → put одной транзакцией readwrite: запись
// игры (putMany), созданная раньше, видна (не пишет); созданная позже — ложится поверх (не затирается заменой).
test('IndexedDB putIf: сравнение и запись — одна транзакция; запись игры не теряется ни в каком порядке', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/privacy.html');
  const r = await page.evaluate(async () => {
    const { idbStore } = await import('/src/platform/idb.ts' as string) as typeof import('../../src/platform/idb.ts');
    const s = await idbStore('theocracy-putif-e2e');
    const enc = (t: string) => new TextEncoder().encode(t), dec = (b: Uint8Array | undefined) => (b ? new TextDecoder().decode(b) : null);
    const P = 'save/save05.tsg', out: unknown[] = [];
    out.push((await s.putIf(P, undefined, enc('первое'))).ok); // слота не было — записано
    out.push((await s.putIf(P, undefined, enc('x'))).ok, dec((await s.putIf(P, enc('другое'), enc('x'))).now)); // не то — нет
    // игра раньше: замена видит свежее
    const g1 = s.putMany([[P, enc('игрок-1')]]);
    const r1 = s.putIf(P, enc('первое'), enc('облако'));
    await g1;
    const a = await r1;
    out.push(a.ok, dec(a.now), dec(await s.get(P)));
    // замена раньше: игра ложится поверх
    const r2 = s.putIf(P, enc('игрок-1'), enc('облако'));
    const g2 = s.putMany([[P, enc('игрок-2')]]);
    const b = await r2; await g2;
    out.push(b.ok, dec(await s.get(P)));
    await s.clear();
    return out;
  });
  expect(r).toEqual([true, false, 'первое', false, 'игрок-1', 'игрок-1', true, 'игрок-2']);
  await ctx.close();
});
