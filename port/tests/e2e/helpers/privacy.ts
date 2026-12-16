// Этап 64: со страницы игры (/play.html) ссылка «privacy» → /privacy.html (самодостаточна: ни одного скрипта, запрос — только
// сама страница) → «в игру» → /play.html. Для превью обычных сборок (build-server.spec.ts, build-user.spec.ts): база «/».
import { expect, type Page } from '@playwright/test';

export async function privacyRoundTrip(page: Page, baseURL: string): Promise<void> {
  const origin = new URL(baseURL).origin;
  await page.goto('/play.html');
  const link = page.locator('#privacy-link');
  await link.scrollIntoViewIfNeeded();
  await expect(link).toBeVisible();
  const urls: string[] = [];
  page.on('request', r => urls.push(r.url()));
  await link.click();
  await expect(page).toHaveURL(`${origin}/privacy.html`);
  await expect(page.locator('#en h1')).toHaveText('Privacy Policy — Theocracy web port');
  expect(await page.locator('script').count()).toBe(0);
  expect(urls).toEqual([`${origin}/privacy.html`]);
  await page.locator('#game-link').click();
  await expect(page).toHaveURL(`${origin}/play.html`);
  await expect(page.locator('#screen')).toBeAttached();
}
