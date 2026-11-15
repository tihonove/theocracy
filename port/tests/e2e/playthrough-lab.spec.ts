// Лаборатория этапа 13 в браузере (критерий 4): вид play («полная игра») на состояниях сквозной партии — каждое открывается
// с модулями игры (все настоящие) без ошибок консоли; «перед боем» + вход в 31 — «пуск»: бой (удары в журнале событий).
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const PLAY = 'modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const IDS = ['pt-month', 'pt-built', 'pt-training', 'pt-march', 'pt-gates', 'pt-emulated', 'pt-escape', 'pt-diplomacy', 'pt-year', 'pt-famine', 'pt-saveload'];

test('play: каждое состояние этапа открывается с модулями игры, кадр нарисован', async ({ page }) => {
  const errors = watchErrors(page);
  for (const id of IDS) {
    await page.goto(`/?view=play&state=built/${id}&${PLAY}`);
    await expect(page.locator('#pt-full')).toContainText('полная игра', { timeout: 60_000 });
    await expect(page.locator('#pt-frame canvas#frame')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  }
  expect(errors).toEqual([]);
});

test('play: pt-gates + вход в 31 — провинция, «пуск» — бой', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=play&state=built/pt-gates&${PLAY}&cmd=enterProvince:province=31&t=1`);
  await expect(page.locator('#pt-screen')).toHaveText('провинция 31', { timeout: 60_000 });
  await page.locator('#speed').selectOption('4');
  await page.locator('#play').click();
  await expect(page.locator('#pt-events')).toContainText('manHit', { timeout: 200_000 });
  await page.locator('#play').click();
  // ERR_INSUFFICIENT_RESOURCES — догрузка анимаций новых каст (известное этапа 6, см. tests/e2e/ai-tactics-lab.spec.ts)
  expect(errors.filter(e => !e.includes('ERR_INSUFFICIENT_RESOURCES'))).toEqual([]);
});
