// Этап 58: сайт на GitHub Pages (playwright.pages58.config.ts) — локальное превью под /theocracy/ или живой адрес (PAGES_URL).
// Критерии 3, 4, 6 (и 5 — против живого адреса): страница игры (с этапа 102 — /theocracy/play.html): вводный блок для чужого
// человека и выбор файлов; ошибок консоли нет, ответов ≥ 400 нет; все запросы — под подпутём, манифесты — из-под него. Во всех трёх браузерах.
// Этап 102: корень /theocracy/ — лаунчер (нет файлов → «Принести файлы игры»), лаборатории нет; старые адреса корня с параметрами
// страницы игры (?classic …) пересылаются на play.html.
// Этап 67: блок облака и кнопка входа (полный путь); без входа — ни одного запроса к облаку и к Google.
// Этап 64: privacy.html под подпутём и ссылки игра ↔ privacy (веб и ?classic) — во всех трёх браузерах.
// Полный путь (только Chromium, критерий 6): папка установленной игры целиком (PAGES_GAME_FOLDER; по умолчанию
// ~/workspace/theocracy/raw/installed — распакованная установка Windows, как у человека; не в git) → отчёт
// «всё совпало» → продолжить → главное меню → Prophecy → провинция; перезагрузка — без повторной загрузки (IndexedDB).
import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { requiredPaths } from '../../src/platform/node/game-manifest.ts';
import { REPO_URL } from '../../src/platform/site.ts';
import { INTRO_SOURCES_EN } from '../../src/app/intro.ts';

const N = requiredPaths().size;
/** Папка установленной игры (в ней data/). Только обязательные файлы — мало: порт читает и другие файлы data/ (см. журнал этапа 58). */
const FOLDER = process.env.PAGES_GAME_FOLDER ?? join(homedir(), 'workspace/theocracy/raw/installed');

/** Ошибки страницы, консоли и ответы ≥ 400; все адреса запросов. */
function watch(page: Page) {
  const errors: string[] = [], bad: string[] = [], urls: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => urls.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  // этап 102: blob: — память страницы, не сеть; обрыв его чтения при перезагрузке/уходе (ERR_ABORTED) — не ошибка сайта (тест мигал и до этапа)
  page.on('requestfailed', r => { if (!(r.url().startsWith('blob:') && r.failure()?.errorText === 'net::ERR_ABORTED')) bad.push(`failed ${r.url()} ${r.failure()?.errorText}`); });
  return { errors, bad, urls };
}

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); // число: кадр 800×600
  await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(250);
}

/** Запрос к серверу облака (по пути: на theocracy.tihonove.dev сайт и сервер — один адрес, этап 106) или ко входу Google. */
const toCloud = (u: string) => { const { host, pathname } = new URL(u); return host === 'accounts.google.com' || /^\/(v1\/|healthz)/.test(pathname); };

test('корень сайта — лаунчер: «нужны файлы игры», ссылки на репозиторий и privacy, лаборатории нет; без ошибок и 404; манифесты из-под подпути', async ({ page, baseURL }) => {
  const w = watch(page);
  const base = new URL(baseURL!);
  const manifests = ['game-manifest.json', 'music-manifest.json'].map(f => page.waitForResponse(r => r.url().split('?')[0] === new URL(f, base).href));
  const cover = page.waitForResponse(r => /\/assets\/cover-[\w-]+\.webp$/.test(r.url())); // замечание 69: обложка — из-под подпути, без файлов игры
  await page.goto('./');
  expect((await cover).status()).toBe(200);
  for (const r of await Promise.all(manifests)) expect(r.status(), r.url()).toBe(200);
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await expect(page.locator('#ln-bring')).toBeVisible();
  await expect(page.locator('.ln-tile')).toHaveCount(3); // образ, папка, zip
  await expect(page.locator(`a[href="${REPO_URL}"]`).first()).toBeAttached();
  await expect(page.locator('a[href="privacy.html"]').first()).toBeAttached();
  await expect(page.locator('#ln-lab-link')).toHaveCount(0); // лаборатория на сайт не публикуется
  await page.waitForTimeout(500); // число: дать дойти поздним запросам (музыка, IndexedDB)
  expect(w.errors).toEqual([]);
  expect(w.bad).toEqual([]);
  const own = w.urls.filter(u => new URL(u).origin === base.origin);
  expect(own.length).toBeGreaterThan(2);
  expect(own.filter(u => !new URL(u).pathname.startsWith(base.pathname))).toEqual([]);
  expect(w.urls.filter(toCloud)).toEqual([]); // этап 67: без входа облака нет
});

test('этап 102: старый адрес корня с параметром страницы игры (?classic) — пересылка на play.html с тем же параметром', async ({ page, baseURL }) => {
  await page.goto('./?classic&mute');
  await expect(page).toHaveURL(new URL('play.html?classic&mute', baseURL).href);
  await expect(page.locator('#intro')).toBeVisible({ timeout: 30_000 });
});

test('страница игры: вводный блок, выбор файлов; без ошибок и 404; манифесты из-под подпути', async ({ page, baseURL }) => {
  const w = watch(page);
  const base = new URL(baseURL!);
  const manifests = ['game-manifest.json', 'music-manifest.json'].map(f => page.waitForResponse(r => r.url().split('?')[0] === new URL(f, base).href));
  await page.goto('play.html');
  for (const r of await Promise.all(manifests)) expect(r.status(), r.url()).toBe(200);
  // вводный блок: что это, какие файлы, что файлы остаются у человека, ссылка на репозиторий
  const intro = page.locator('#intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await expect(intro).toContainText('unofficial web port');
  await expect(intro).toContainText('Prophecy');
  await expect(intro.locator('#intro-sources li')).toHaveCount(INTRO_SOURCES_EN.length); // этап 59: + образ диска
  await expect(intro).toContainText('Nothing is uploaded');
  await expect(intro.locator(`a[href="${REPO_URL}"]`)).toBeVisible();
  // выбор файлов
  await expect(page.locator('#uploader')).toBeVisible();
  await expect(page.locator('#pick-dir')).toBeVisible();
  await expect(page.locator('#pick-zip')).toBeVisible();
  await expect(page.locator('#drop')).toBeVisible();
  await expect(page.locator('#report-required')).toContainText(`0 из ${N} совпали`);
  // ссылки «лаборатория» нет — вместо неё репозиторий
  await expect(page.locator('#lab-link')).toHaveCount(0);
  await expect(page.locator('#repo-link')).toHaveAttribute('href', REPO_URL);
  await page.waitForTimeout(500); // число: дать дойти поздним запросам (музыка, IndexedDB)
  expect(w.errors).toEqual([]);
  expect(w.bad).toEqual([]);
  const own = w.urls.filter(u => new URL(u).origin === base.origin);
  expect(own.length).toBeGreaterThan(2);
  expect(own.filter(u => !new URL(u).pathname.startsWith(base.pathname))).toEqual([]);
  expect(w.urls.filter(toCloud)).toEqual([]); // этап 67: без входа облака нет
});

// Этап 64: политика конфиденциальности под подпутём — /theocracy/privacy.html: самодостаточна (запрос — только сама страница, без
// скриптов), 360 px — без горизонтальной прокрутки; со страницы игры (веб и ?classic) — ссылка на неё, с неё «в игру» — play.html (этап 102).
test('privacy.html под подпутём: только сама страница, без скриптов; 360 px — без горизонтальной прокрутки', async ({ page, baseURL }) => {
  const w = watch(page);
  await page.setViewportSize({ width: 360, height: 740 }); // число: ширина телефона
  await page.goto('privacy.html');
  await expect(page.locator('#en h1')).toHaveText('Privacy Policy — Theocracy web port');
  await expect(page.locator('#ru h1')).toHaveText('Политика конфиденциальности — веб-порт Theocracy');
  await expect(page.locator('#game-link')).toHaveAttribute('href', 'play.html'); // этап 102: корень — лаунчер, игра — play.html
  await page.waitForTimeout(300); // число: дать дойти поздним запросам, если бы они были
  const sc = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sc.sw, 'горизонтальная прокрутка на 360 px').toBeLessThanOrEqual(sc.cw);
  expect(await page.locator('script').count()).toBe(0);
  expect(w.errors).toEqual([]);
  expect(w.bad).toEqual([]);
  expect(w.urls).toEqual([new URL('privacy.html', baseURL).href]);
});

for (const q of ['', '?classic']) {
  test(`страница игры (${q || 'веб'}): ссылка «privacy» → privacy.html под подпутём → «в игру» → play.html`, async ({ page, baseURL }) => {
    const w = watch(page);
    const base = new URL(baseURL!);
    await page.goto('play.html' + q); // этап 102: игра — play.html
    const link = page.locator('#privacy-link');
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(new URL('privacy.html', base).href);
    await expect(page.locator('#en h1')).toBeVisible();
    await page.locator('#game-link').click();
    await expect(page).toHaveURL(new URL('play.html', base).href);
    await expect(page.locator('#screen')).toBeAttached();
    await expect(page.locator('#intro')).toBeVisible({ timeout: 30_000 }); // страница игры (без файлов — вводный блок)
    expect(w.bad).toEqual([]);
    expect(w.urls.filter(u => !u.startsWith('blob:') && !u.startsWith('data:') && !(new URL(u).origin === base.origin && new URL(u).pathname.startsWith(base.pathname)))).toEqual([]);
  });
}

test('корень хоста (вне подпути) — 404, как на Pages (только локальное превью)', async ({ request, baseURL }) => {
  test.skip(!!process.env.PAGES_URL, 'живой сайт: корень хоста — чужой (сайт пользователя GitHub), не проверяем');
  test.skip(new URL(baseURL!).pathname === '/', 'этап 106: сайт в корне домена (playwright.cf106.config.ts) — «вне подпути» нет');
  expect((await request.get(new URL('/', baseURL).href)).status()).toBe(404);
  expect((await request.get(new URL('/game-manifest.json', baseURL).href)).status()).toBe(404);
  expect((await request.get(new URL('game-manifest.json', baseURL).href)).status()).toBe(200);
});

test.describe('с папкой установленной игры', () => {
  test('папка → «всё совпало» → меню → Prophecy → провинция; перезагрузка — из IndexedDB', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'полный путь — Chromium; Firefox и WebKit — открытие и выбор файлов (критерий 6)');
    test.setTimeout(300_000);
    expect(existsSync(join(FOLDER, 'data')), `нет папки игры ${FOLDER}/data (PAGES_GAME_FOLDER)`).toBe(true);
    const w = watch(page);
    await page.goto('play.html?classic'); // классический кадр 800×600 — щелчки по меню в координатах оригинала (этап 102: игра — play.html)
    await expect(page.locator('#uploader')).toBeVisible({ timeout: 30_000 });
    await page.locator('#pick-dir').setInputFiles(FOLDER);
    await expect(page.locator('#progress')).toContainText('готово', { timeout: 120_000 });
    await expect(page.locator('#report-required')).toHaveText(`обязательные для Prophecy: ${N} из ${N} совпали`);
    await page.locator('#continue').click();
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await expect(page.locator('#intro')).toBeHidden();
    await expect(page.locator('#uploader')).toHaveCount(0);
    // этап 67: блок облачных сохранений под кадром, кнопка входа; без входа к облаку и к Google не ходит (проверка — в конце)
    await expect(page.locator('#cloud button[data-act="signin"]')).toHaveText('Войти через Google');
    await clickAt(page, 60, 261); // Prophecy
    await clickAt(page, 464, 537); // Ok → провинция 25
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
    await page.reload();
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await expect(page.locator('#uploader')).toHaveCount(0);
    await expect(page.locator('#files-bar')).toContainText('загруженные пользователем (IndexedDB');
    await expect(page.locator('#cloud')).toBeVisible(); // этап 67
    // этап 102: файлы есть — лаунчер (корень) в «готово»; «Играть» → страница игры → меню
    await page.goto('./');
    await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'ready', { timeout: 60_000 });
    await expect(page.locator('#ln-files-line')).toHaveAttribute('data-ok', String(N));
    await page.locator('#ln-play').click();
    await expect(page).toHaveURL(/\/play\.html$/);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    expect(w.urls.filter(toCloud)).toEqual([]); // этап 67: без входа — ни одного запроса
    expect(w.errors).toEqual([]);
    expect(w.bad).toEqual([]);
  });
});
