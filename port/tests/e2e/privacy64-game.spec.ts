// Этап 64 (критерии 1, 3): страница политики конфиденциальности на дев-сервере — /privacy.html открывается, самодостаточна (все
// запросы — к своему серверу, только сама страница), читается на телефоне (360 px — без горизонтальной прокрутки); со страницы
// игры (веб-режим и ?classic) — ссылка «privacy» на неё, с неё — «в игру» обратно на страницу игры. Сайт под /theocracy/ —
// tests/e2e/pages-site.spec.ts (playwright.pages58.config.ts).
//   npx playwright test -c playwright.privacy64.config.ts   (дев-сервер на E2E_PORT, по умолчанию 5188)
import { expect, test, type Page } from '@playwright/test';

/** Ошибки страницы и консоли, ответы ≥ 400, адреса всех запросов. */
function watch(page: Page) {
  const errors: string[] = [], bad: string[] = [], urls: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => urls.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  return { errors, bad, urls };
}

test('/privacy.html: открывается, два языка, ни скриптов, ни запросов кроме самой страницы; 360 px — без горизонтальной прокрутки', async ({ page, baseURL }) => {
  const w = watch(page);
  await page.setViewportSize({ width: 360, height: 740 }); // число: ширина телефона
  await page.goto('/privacy.html');
  await expect(page.locator('#en h1')).toHaveText('Privacy Policy — Theocracy web port');
  await expect(page.locator('#ru h1')).toHaveText('Политика конфиденциальности — веб-порт Theocracy');
  await expect(page.locator('#en')).toContainText('Cloud saves are optional.'); // этап 67: облако работает (было «not enabled yet»)
  await expect(page.locator('#game-link')).toHaveAttribute('href', 'play.html');
  await page.waitForTimeout(300); // число: дать дойти поздним запросам, если бы они были
  const scroll = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(scroll.sw, 'горизонтальная прокрутка на 360 px').toBeLessThanOrEqual(scroll.cw);
  expect(await page.locator('script:not([src^="/@vite/"])').count()).toBe(0); // клиент HMR дев-сервера — не скрипт страницы
  expect(w.errors).toEqual([]);
  expect(w.bad).toEqual([]);
  const origin = new URL(baseURL!).origin;
  // дев-сервер Vite сам вставляет клиент HMR (/@vite/client и его env.mjs) — это не скрипт страницы (в сборке его нет:
  // build.test.ts, pages-build.test.ts; превью сборки — pages-site.spec.ts)
  const own = w.urls.filter(u => !/^\/(@vite\/|node_modules\/vite\/dist\/client\/)/.test(new URL(u).pathname));
  expect(own).toEqual([`${origin}/privacy.html`]);
});

for (const mode of ['web', 'classic'] as const) {
  test(`страница игры (?${mode}): ссылка «privacy» → /privacy.html → «в игру» → страница игры`, async ({ page, baseURL }) => {
    const w = watch(page);
    await page.goto(`/play.html?${mode}`);
    await expect(page.locator('#state')).toHaveAttribute('data-mode', mode, { timeout: 60_000 });
    const link = page.locator('#privacy-link');
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', 'privacy.html');
    await link.click();
    await expect(page).toHaveURL(`${baseURL}/privacy.html`);
    await expect(page.locator('#en h1')).toBeVisible();
    await page.locator('#game-link').click();
    await expect(page).toHaveURL(`${baseURL}/play.html`);
    await expect(page.locator('#screen')).toBeVisible();
    await expect(page.locator('#state')).toHaveAttribute('data-mode', /^(web|classic)$/, { timeout: 60_000 });
    const origin = new URL(baseURL!).origin;
    expect(w.urls.filter(u => !u.startsWith('blob:') && !u.startsWith('data:') && new URL(u).origin !== origin)).toEqual([]); // наружу — ни одного запроса
    expect(w.bad).toEqual([]);
  });
}
