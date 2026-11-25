// Лаборатория «бой против записи эталона» в браузере (этап 26, критерий 4): вид battle-exact на battle/c2 — дев-сервер
// раздаёт start.tsg и покадровый срез из work/ (port/states/battles/c2.json); шаг — кадр, номер кадра растёт, статус
// «совпадает / расходится», первый расходящийся кадр, кадр на canvas. Записи нет в work/ — проверка пропускается.
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const MODS = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const C2 = `/?view=battle-exact&state=battle/c2&modules=${MODS}&game=pause&cmd=enterProvince:province=32`;

test('battle-exact: c2 — шаг по кадрам, сверка с записью эталона', async ({ page, request }) => {
  const idx = await (await request.get('/lab-work/index.json')).json() as Record<string, string>;
  test.skip(idx['26-battle-exact/lab/c2.json'] !== 'ok', 'нет записи эталона c2 в work/ (lab_slice.py)');
  const errors = watchErrors(page);
  await page.goto(`${C2}&t=5`);
  await expect(page.locator('#be-frame')).toHaveText('5', { timeout: 60_000 });
  await expect(page.locator('#be-status')).toHaveAttribute('data-v', 'match');
  await expect(page.locator('#be-frame-box canvas#frame')).toHaveAttribute('data-screen', 'battle-exact', { timeout: 60_000 });
  await page.locator('#step').click();
  await expect(page.locator('#be-frame')).toHaveText('6');
  expect(await page.locator('#address').getAttribute('href')).toContain('t=6');
  await page.locator('#speed').selectOption('60');
  await page.locator('#play').click();
  await expect.poll(async () => Number(await page.locator('#be-frame').textContent()), { timeout: 60_000 }).toBeGreaterThan(200);
  await page.locator('#play').click();
  await expect(page.locator('#be-first')).toContainText('сверено кадров');
  expect(errors).toEqual([]);
});

test('battle-exact: записи нет — сказано, не падает', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=battle-exact&state=init&modules=combat=original&t=1`);
  await expect(page.locator('#be-norecord')).toContainText('нет записи эталона', { timeout: 60_000 });
  expect(errors).toEqual([]);
});
