// Лаборатория экономики в браузере (этап 7, кусок Г): вид economy — кадр провинции и таблицы; кнопка «−» у рабов
// лесопилки шлёт assignWorkers (число в таблице меняется, команда — в адресе cmd=, перезагрузка адреса даёт то же);
// «шаг: сутки» двигает стройку (Need убывает); форма «построить» ставит фундамент.
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const cell = (page: Page, b: number, k: string) => page.locator(`#econ-buildings tr[data-b="${b}"] td[data-k="${k}"]`);

test('вид economy: таблицы и кадр; действие → число и адрес; адрес воспроизводит', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=economy&state=built/econ-hut-slaves&modules=economy=original&game=pause');
  await expect(page.locator('#econ-buildings')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#econ-impl')).toHaveText('original');
  await expect(page.locator('#econ-frame canvas#frame')).toBeVisible();
  await expect(page.locator('#econ-frame #frame-status')).toContainText('провинция 25', { timeout: 60_000 });
  await expect(cell(page, 462, 'slaves')).toHaveText('0(8)');
  await expect(cell(page, 462, 'monthly')).toHaveText('3');
  await page.locator('#econ-buildings tr[data-b="462"] button[data-delta="-1"]').first().click();
  await expect(cell(page, 462, 'slaves')).toHaveText('0(7)');
  await expect(page.locator('#econ-action-status')).toHaveText('assignWorkers: исполнено');
  const href = await page.locator('#address').getAttribute('href');
  expect(href).toContain('cmd=assignWorkers:tribe=0,province=25,building=462,caste=25,count=7');
  await page.goto('/' + href);
  await expect(cell(page, 462, 'slaves')).toHaveText('0(7)', { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('сутки Realm двигают стройку; форма «построить» ставит фундамент', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=economy&state=built/econ-build-hut&modules=economy=original');
  await expect(page.locator('#econ-buildings')).toBeVisible({ timeout: 60_000 });
  const row = page.locator('#econ-buildings tr').last();
  const need0 = await row.locator('td[data-k="need"]').textContent();
  for (let i = 0; i < 5; i++) await page.locator('#step-day').click();
  await expect(row.locator('td[data-k="need"]')).not.toHaveText(need0!);
  const n0 = await page.locator('#econ-buildings tr[data-b]').count();
  const form = page.locator('form[data-act="build"]');
  await form.locator('select[name="type"]').selectOption({ label: 'Store1' });
  await form.locator('input[name="x"]').fill('30');
  await form.locator('input[name="y"]').fill('97');
  await form.locator('button').click();
  await expect(page.locator('#econ-buildings tr[data-b]')).toHaveCount(n0 + 1);
  await expect(page.locator('#econ-buildings tr[data-b]').last().locator('td[data-k="state"]')).toHaveText('стройка');
  expect(errors).toEqual([]);
});
