// Дымовой прогон лаборатории (дев-сервер): список «вид × состояние», каждая пара открывается без ошибок в консоли,
// шаг меняет дату, адрес с тактом воспроизводим, пуск/пауза пишут такт в адрес, сохранить/открыть .tsg.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}

test('главная: список «вид × состояние», не меньше 10 состояний, все с файлами', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 30_000 });
  const n = Number(await page.locator('#count').textContent());
  expect(n).toBeGreaterThanOrEqual(10);
  const views = await page.locator('#catalog tr').first().locator('th').count() - 4; // столбцы видов (этап 6 добавил виды-кадры)
  expect(views).toBeGreaterThanOrEqual(1);
  await expect(page.locator('#catalog a.cell')).toHaveCount(n * views);
  await expect(page.locator('#catalog tr.missing')).toHaveCount(0);
  for (const o of ['стартовое', 'сохранение эталона', 'собрано кодом']) await expect(page.locator('#catalog')).toContainText(o);
  expect(errors).toEqual([]);
});

test('каждая пара «вид × состояние» открывается без ошибок; шаг «сутки» меняет дату', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 30_000 });
  const hrefs = await page.locator('#catalog a.cell[data-view="table"]').evaluateAll(as => as.map(a => (a as HTMLAnchorElement).getAttribute('href')!));
  expect(hrefs.length).toBeGreaterThanOrEqual(10);
  // время — от размера каталога: ~1–1,5 с на состояние в одиночку (143 состояния — ~2,6 мин), запас ×2 под параллельные прогоны
  test.setTimeout(60_000 + hrefs.length * 3_000);
  for (const h of hrefs) {
    const errors = watchErrors(page);
    await page.goto('/' + h);
    await expect(page.locator('#date'), h).toHaveText(/^\d{4}\/\d{2}\/\d{2}$/, { timeout: 30_000 });
    await expect(page.locator('#error')).toHaveCount(0);
    await expect(page.locator('#modules')).toContainText('заглушка');
    const before = await page.locator('#date').textContent();
    await page.locator('#step-day').click();
    await expect(page.locator('#status')).toContainText(/сутки за|суток нет/);
    if ((await page.locator('#status').textContent())!.includes('осада')) {
      // состояние с осадой (провинция игрока атакована, игрок не входил): сутки стоят, game=run не пускает (этап 28, spain-closed ✅)
      await expect(page.locator('#date'), h).toHaveText(before!);
    } else {
      await expect(page.locator('#date'), h).not.toHaveText(before!);
      await expect(page.locator('#status')).toContainText('сутки за');
    }
    expect(errors, h).toEqual([]);
    page.removeAllListeners('console');
    page.removeAllListeners('pageerror');
  }
});

test('адрес с тактом воспроизводим: дважды один адрес → тот же текст таблицы', async ({ page }) => {
  const q = '/?view=table&state=built/stores-full&t=300&scale=100&modules=economy=stub,ai=stub';
  const text = async () => {
    await page.goto(q);
    await expect(page.locator('#tick')).toHaveText('300', { timeout: 30_000 });
    return page.locator('#view').innerText();
  };
  const a = await text();
  const b = await text();
  expect(a).toBe(b);
  expect(a).toContain('такт 300');
  expect(a).not.toContain('1419/07/04 ('); // при шкале 100 за 300 тактов прошли сутки
});

test('шаг такта, пуск/пауза, скорость — такт и скорость в адресе; перезагрузка даёт ту же дату', async ({ page }) => {
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#tick')).toHaveText('0', { timeout: 30_000 });
  await page.locator('#step').click();
  await expect(page.locator('#tick')).toHaveText('1');
  await expect(page).toHaveURL(/t=1(&|$)/);
  await page.locator('#speed').selectOption('12');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText(/пауза/);
  await expect.poll(async () => Number(await page.locator('#tick').textContent()), { timeout: 15_000 }).toBeGreaterThan(30);
  await page.locator('#play').click();
  const tick = await page.locator('#tick').textContent();
  const date = await page.locator('#date').textContent();
  expect(date).not.toBe('1419/07/04');
  await expect(page).toHaveURL(new RegExp(`t=${tick}&speed=12`));
  await page.reload();
  await expect(page.locator('#tick')).toHaveText(tick!, { timeout: 30_000 });
  await expect(page.locator('#date')).toHaveText(date!);
});

test('game=pause: время Realm заперто, сутки не наступают', async ({ page }) => {
  await page.goto('/?view=table&state=init&game=pause');
  await expect(page.locator('#clock')).toContainText('заперто', { timeout: 30_000 });
  await page.locator('#step-day').click();
  await expect(page.locator('#status')).toContainText('суток нет');
  await expect(page.locator('#date')).toHaveText('1419/07/04');
});

test('сохранить .tsg и открыть свой .tsg', async ({ page }) => {
  await page.goto('/?view=table&state=built/treasury-0&t=14');
  await expect(page.locator('#summary')).toContainText('казна 0', { timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(dl.suggestedFilename()).toBe('built-treasury-0-t14.tsg');
  const saved = readFileSync((await dl.path())!);
  expect(saved.length).toBeGreaterThan(100_000);

  await page.goto('/');
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 30_000 });
  await page.locator('#open-tsg').setInputFiles({ name: 'mine.tsg', mimeType: 'application/octet-stream', buffer: saved });
  await expect(page).toHaveURL(/state=human\/mine\.tsg/);
  await expect(page.locator('#summary')).toContainText('казна 0', { timeout: 30_000 });
  await expect(page.locator('#date')).toHaveText('1419/07/05');
  await page.goto('/');
  await expect(page.locator('#catalog')).toContainText('human/mine.tsg');
});

test('ошибка адреса — понятное сообщение', async ({ page }) => {
  await page.goto('/?view=table&state=нет/такого');
  await expect(page.locator('#error')).toContainText('нет состояния', { timeout: 30_000 });
  await page.goto('/?view=table&t=abc');
  await expect(page.locator('#error')).toContainText('целое');
});
