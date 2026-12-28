// Этап 77, критерий 4: «скачать сохранение» на /play.html (блок #dl вне кадра, src/app/save-download.ts) — путём человека в
// классике: Prophecy → Ok → провинция → Escape → Realm → Save → slot 4 → Ok; затем в списке «скачать сохранение из слота» —
// слот 4 с именем позиции, кнопка «скачать .tsg» → файл save03.tsg, байты которого равны байтам слота в хранилище
// (крючок __theo.slot — только чтение). Пустой слот — сообщение «слот N пуст», файла нет.
//   E2E_PORT=5303 npx playwright test -c playwright.dl77.config.ts
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';

type Theo = { __theo: { slot(i: number): Promise<string | null> } };

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600; // число: кадр 800×600 (классика)
  await page.mouse.move(px, py); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(150); // число: мс
}
const screen = (page: Page) => page.locator('#state');

test('сохранить в слот 4 → «скачать .tsg» → байты файла равны слоту', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/play.html?mute&classic');
  await ready(page, 'menu', 90_000);

  // пустой слот: сообщение, файла нет
  await page.locator('#dl-slot').selectOption({ value: '3' });
  await page.locator('#dl-btn').click();
  await expect(page.locator('#dl-status')).toHaveText('slot 4 is empty');

  await clickAt(page, 60, 261); // Prophecy
  await ready(page, 'intro', 30_000);
  await clickAt(page, 464, 537); // Ok → провинция 25
  await ready(page, 'game', 90_000);
  await page.keyboard.press('Escape');
  await ready(page, 'realm', 60_000);
  await settled(page);
  await clickAt(page, 120, 13); // Save
  await ready(page, 'save');
  await settled(page);
  await clickAt(page, 400, 156 + 31 * 3); // слот 4 → окно имени
  const name = await page.evaluate(() => (window as never as { theo: { shell: { saveName: string } } }).theo.shell.saveName);
  await clickAt(page, 364, 330); // Ok
  await ready(page, 'realm');
  await settled(page);

  const slot = await page.evaluate(() => (window as never as Theo).__theo.slot(3));
  expect(slot).not.toBeNull();
  const want = Buffer.from(slot!, 'base64');
  expect(want.length).toBeGreaterThan(1000); // число: настоящее сохранение партии

  const sel = page.locator('#dl-slot');
  await sel.focus(); // подписи перечитываются при открытии списка
  await expect(sel.locator('option[value="3"]')).toHaveText(`4 — ${name}`);
  await sel.selectOption({ value: '3' });
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#dl-btn').click()]);
  expect(file.suggestedFilename()).toBe('save03.tsg');
  const got = readFileSync((await file.path())!);
  expect(got.length).toBe(want.length);
  expect(got.equals(want)).toBe(true);
  await expect(page.locator('#dl-status')).toHaveText(`slot 4 → save03.tsg (${want.length} bytes)`);
  expect(errors).toEqual([]);
});
