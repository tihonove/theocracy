// Лаборатория боя в браузере (этап 8, кусок Е): вид combat — кадр провинции с панелью людей, таблицы, бой идёт («пуск» —
// удары в журнале, HP падает), кнопка «охранять» шлёт manGuard (команда — в адресе cmd=, перезагрузка адреса даёт то же),
// правая кнопка по кадру — manMove, человек доходит; вид battle-stat — окно итогов.
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const ENTER = 'cmd=enterProvince:province=25';

test('combat: бой идёт; «охранять» → адрес; адрес воспроизводит', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=combat&state=built/fight-5v5&modules=combat=original&${ENTER}&t=1`);
  await expect(page.locator('#cb-men')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#cb-impl')).toHaveText('original');
  await expect(page.locator('#cb-frame canvas#frame')).toBeVisible();
  await expect(page.locator('#cb-frame #frame-status')).toContainText('выделено', { timeout: 60_000 });
  await expect(page.locator('#cb-men tr.sel')).toHaveCount(5);
  await page.locator('[data-act="guard"]').click();
  await expect(page.locator('#cb-action-status')).toHaveText('manGuard: исполнено');
  const href = await page.locator('#address').getAttribute('href');
  expect(href).toMatch(/cmd=1@manGuard:tribe=0,province=25,men=(\d+\.){5}/);
  await page.locator('#speed').selectOption('12');
  await page.locator('#play').click();
  await expect(page.locator('#cb-events')).toContainText('manHit', { timeout: 60_000 });
  await page.locator('#play').click();
  await page.goto('/' + href);
  await expect(page.locator('#cb-men tr.sel')).toHaveCount(5, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('combat: правая кнопка по кадру — идти, дошёл', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=combat&state=built/move-open&modules=combat=original&${ENTER}&t=1`);
  await expect(page.locator('#cb-men tr.sel')).toHaveCount(1, { timeout: 60_000 });
  await expect(page.locator('#cb-frame #frame-status')).toContainText('выделено', { timeout: 60_000 });
  const before = await page.locator('#cb-men tr.sel td[data-k="cell"]').textContent();
  const c = (await page.locator('#cb-frame canvas#frame').boundingBox())!;
  // камера — на выделенном: он в середине окна карты (640×546 с 30-й строки); правая кнопка на 4 клетки левее
  await page.mouse.click(c.x + 320 - 128, c.y + 30 + 273, { button: 'right' });
  await expect(page.locator('#cb-action-status')).toHaveText('manMove: исполнено', { timeout: 30_000 });
  expect(await page.locator('#address').getAttribute('href')).toContain('manMove:tribe=0,province=25,men=');
  await page.locator('#speed').selectOption('12');
  await page.locator('#play').click();
  await expect(page.locator('#cb-men tr.sel td[data-k="cell"]')).not.toHaveText(before!, { timeout: 30_000 });
  await expect(page.locator('#cb-men tr.sel td[data-k="doing"]')).toHaveText(/^0/, { timeout: 60_000 });
  await page.locator('#play').click();
  expect(errors).toEqual([]);
});

test('battle-stat: окно итогов на состоянии', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=battle-stat&state=built/fight-10v10&win=0');
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'battle-stat', { timeout: 60_000 });
  await expect(page.locator('#frame-status')).toContainText('Defeat');
  expect(errors).toEqual([]);
});

// Все 16 состояний этапа × вид combat (адреса out/how-to-run.md §1): страница открывается, таблицы и кадр есть, ошибок нет.
const STATES = ['move-open', 'move-around-building', 'move-forest', 'move-squad', 'move-enter-building', 'squad-march', 'squad-vs-squad',
  'capture-palace', 'last-defender', 'surrender-fight', 'fight-1v1', 'fight-5v5', 'fight-archers', 'fight-10v10', 'fight-cannon', 'fight-hero-item'];
test('combat: каждое состояние этапа открывается (адреса how-to-run.md)', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = watchErrors(page);
  for (const id of STATES) {
    await page.goto(`/?view=combat&state=built/${id}&modules=combat=original&${ENTER}`);
    await expect(page.locator('#cb-impl'), id).toHaveText('original', { timeout: 60_000 });
    await expect(page.locator('#cb-men tr').first(), id).toBeVisible();
    await expect(page.locator('#cb-frame #frame-status'), id).toContainText('выделено', { timeout: 60_000 });
  }
  expect(errors).toEqual([]);
});
