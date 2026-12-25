// Этап 102: лаунчер — первая страница (index.html). Свой конфиг — playwright.launcher102.config.ts (проекты server и user); в общем
// e2e — проект dev («файлы с сервера»), тесты режима user там пропускаются (режим — data-files у <html>).
//   • файлы с сервера: «готово» → «Играть» → страница игры (меню), широкий экран и телефон; свой .tsg в слот → «Продолжить» →
//     play.html?load=1 → сразу Realm; Tab доходит до «Играть», фокус виден; на телефоне нет горизонтальной прокрутки;
//   • прямые адреса живут: ?lab и параметры лаборатории — лаборатория, ?classic — пересылка на play.html?classic;
//   • принеси свои: «нет файлов» → «Принести файлы игры»; чужой zip → ошибка «не те файлы» → «ещё раз»; показ импорта (?demo).
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}
const filesMode = async (page: Page) => { await page.waitForSelector('html[data-files]', { state: 'attached', timeout: 30_000 }); return page.locator('html').getAttribute('data-files'); };
const PHONE = { width: 390, height: 844 };

/** Сохранение для «Продолжить»: лаборатория (стартовое состояние) → «сохранить .tsg». */
async function labSave(page: Page): Promise<Buffer> {
  await page.goto('/?view=table&state=init&t=2');
  await expect(page.locator('#date')).toHaveText(/^\d{4}\/\d{2}\/\d{2}$/, { timeout: 60_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const { readFileSync } = await import('node:fs');
  return readFileSync((await dl.path())!);
}

for (const [name, vp] of [['широкий экран', null], ['телефон', PHONE]] as const) {
  test(`файлы с сервера (${name}): лаунчер «готово» → Играть → страница игры, меню`, async ({ page }) => {
    if (vp) await page.setViewportSize(vp);
    const errors = watchErrors(page);
    await page.goto('/');
    test.skip(await filesMode(page) !== 'server', 'режим «файлы с сервера»');
    await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    await expect(page.locator('.ln-title')).toHaveText('THEOCRACY');
    const play = page.locator('#ln-play');
    await expect(play).toBeVisible();
    await expect(play).toHaveAttribute('href', /^play\.html/);
    const sc = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(sc.sw, 'горизонтальная прокрутка').toBeLessThanOrEqual(sc.cw);
    await play.click();
    await expect(page).toHaveURL(/\/play\.html/);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    expect(errors).toEqual([]);
  });
}

test('клавиатура: Tab доходит до «Играть», фокус виден; язык переключается и запоминается', async ({ page }) => {
  await page.goto('/');
  test.skip(await filesMode(page) !== 'server', 'режим «файлы с сервера»');
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  let found = false;
  for (let i = 0; i < 12 && !found; i++) { // число: шагов Tab — шапка (знак, RU, EN), затем «Играть»
    await page.keyboard.press('Tab');
    found = await page.evaluate(() => document.activeElement?.id === 'ln-play');
  }
  expect(found, 'Tab не дошёл до «Играть»').toBe(true);
  const outline = await page.locator('#ln-play').evaluate(e => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth);
  expect(outline).toMatch(/^solid [1-9]/);
  await page.locator('[data-act="lang"][data-lang="en"]').click();
  await expect(page.locator('#ln-play')).toContainText('Play');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.locator('#ln-play')).toContainText('Play', { timeout: 30_000 });
  await page.locator('[data-act="lang"][data-lang="ru"]').click();
  await expect(page.locator('#ln-play')).toContainText('Играть');
});

test('свой .tsg в слот → «Продолжить» → play.html?load=1 → сразу Realm; режим «Классика» — в адресе', async ({ page }) => {
  await page.goto('/');
  test.skip(await filesMode(page) !== 'server', 'режим «файлы с сервера»');
  const tsg = await labSave(page);
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  await page.locator('#ln-sec-saves > summary').click();
  await page.locator('#ln-open-tsg').setInputFiles({ name: 'mine.tsg', mimeType: 'application/octet-stream', buffer: tsg });
  await expect(page.locator('#ln-open-status')).toContainText(/(слот|slot) 1/, { timeout: 30_000 });
  await expect(page.locator('.ln-slot[data-slot="0"]')).toBeVisible();
  // режим — «Классика» (сервер e2e по умолчанию тоже classic: в адресе ничего; «Веб» — ?web)
  await page.locator('#ln-sec-screen > summary').click();
  await page.locator('input[name="ln-mode"][value="web"]').check({ force: true });
  await expect(page.locator('#ln-continue')).toHaveAttribute('href', /web/);
  await page.locator('input[name="ln-mode"][value="classic"]').check({ force: true });
  const cont = page.locator('#ln-continue');
  await expect(cont).toHaveAttribute('href', 'play.html?load=1');
  await cont.click();
  await expect(page).toHaveURL(/\/play\.html\?load=1$/);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  // чужой файл — не сохранение
  await page.goto('/');
  await page.locator('#ln-sec-saves > summary').click();
  await page.locator('#ln-open-tsg').setInputFiles({ name: 'junk.tsg', mimeType: 'application/octet-stream', buffer: Buffer.from('not a save') });
  await expect(page.locator('#ln-open-status')).toContainText('junk.tsg');
  await expect(page.locator('#ln-open-status')).toHaveClass(/ln-bad/);
  expect(errors).toEqual([]);
});

test('прямые адреса: ?lab и параметры лаборатории — лаборатория; ?classic — пересылка на play.html?classic', async ({ page }) => {
  await page.goto('/');
  test.skip(await filesMode(page) !== 'server', 'режим «файлы с сервера»');
  await page.goto('/?lab');
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 60_000 });
  await expect(page).toHaveTitle('Theocracy — лаборатория');
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#date')).toHaveText(/^\d{4}\/\d{2}\/\d{2}$/, { timeout: 60_000 });
  await expect(page.locator('#controls a[href="?lab"]')).toBeVisible(); // «← список» — на ?lab (корень — лаунчер)
  await page.goto('/?classic&mute');
  await expect(page).toHaveURL(/\/play\.html\?classic&mute$/);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await expect(page.locator('#launcher-link')).toHaveAttribute('href', './');
});

test('принеси свои: нет файлов → «Принести файлы игры»; чужой zip → «не те файлы» → ещё раз; показ импорта', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  test.skip(await filesMode(page) !== 'user', 'режим «принеси свои»');
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await expect(page.locator('#ln-bring')).toBeVisible();
  await expect(page.locator('#ln-play')).toHaveCount(0);
  await page.locator('#ln-pick-any').setInputFiles({ name: 'readme.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'error', { timeout: 60_000 });
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-error', 'not-game');
  await expect(page.locator('#ln-stage [role="alert"]')).toBeVisible();
  await expect(page.locator('#ln-bring')).toBeVisible(); // «Принести файлы ещё раз»
  await page.goto('/?demo=importing');
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'importing', { timeout: 30_000 });
  await expect(page.locator('.ln-frieze[role="progressbar"]')).toHaveAttribute('aria-valuenow', '42');
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  const sc = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sc.sw, 'горизонтальная прокрутка').toBeLessThanOrEqual(sc.cw);
  expect(errors).toEqual([]);
});
