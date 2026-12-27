// Этап 106: копия игры из Steam в сборке «принеси свои файлы» (playwright.steam106.config.ts): лаунчер → импорт (папка или файл, как у
// игрока) → «готово» → Играть → главный экран → Prophecy → провинция → Realm → сутки идут → сохранение → перезагрузка → загрузка →
// та же дата. Копия — STEAM106_COPY; нет — пропуск. Пройденные шаги — STEAM106_RESULT (json) для отчёта проверки.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, statSync, writeFileSync } from 'node:fs';

const COPY = process.env.STEAM106_COPY, RESULT = process.env.STEAM106_RESULT;
const steps: string[] = [];
const step = (s: string) => { steps.push(s); console.log(`[steam106] ${s}`); if (RESULT) writeFileSync(RESULT, JSON.stringify({ steps })); };

const screen = (page: Page) => page.locator('#state');
const day = (page: Page) => page.evaluate(() => (window as never as { __theo: { day(): number | null } }).__theo.day());
const settled = (page: Page) => page.evaluate(() => (window as never as { theo: { settled(): Promise<void> } }).theo.settled());
const slots = (page: Page) => page.evaluate(() => (window as never as { theo: { shell: { slots: (string | null)[] } } }).theo.shell.slots);
async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); // число: кадр 800×600 (классика)
  await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(300); // число: мс
}

test('копия игры: импорт → главный экран → Prophecy → первые сутки → сохранение → загрузка', async ({ page }) => {
  test.skip(!COPY, 'нет STEAM106_COPY — путь к копии игры (папка, zip, образ)');
  expect(existsSync(COPY!), `нет ${COPY}`).toBe(true);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto('/');
  const stage = page.locator('#ln-stage');
  await expect(stage).toHaveAttribute('data-phase', 'need-files', { timeout: 60_000 });
  const dir = statSync(COPY!).isDirectory(), t0 = Date.now();
  await page.locator(dir ? '#ln-pick-dir' : '#ln-pick-any').setInputFiles(COPY!);
  await expect(stage).toHaveAttribute('data-phase', /^(ready|error)$/, { timeout: 600_000 });
  if (await stage.getAttribute('data-phase') === 'error') throw new Error(`лаунчер не принял копию: ${await stage.innerText()}`);
  await page.locator('#ln-sec-files > summary').click();
  const line = page.locator('#ln-files-line');
  step(`импорт (${dir ? 'папка' : 'файл'}): обязательных ${await line.getAttribute('data-ok')} из ${await line.getAttribute('data-total')} совпали, ${Math.round((Date.now() - t0) / 1000)} с`);

  await expect(page.locator('#ln-play')).toBeVisible();
  await page.goto('/play.html?classic'); // «Играть» ведёт на play.html; классика — кадр 800×600, координаты оригинала
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await page.evaluate(() => { (window as never as { theo: { videos: { queue: unknown[] } } }).theo.videos.queue.length = 0; }); // заставки — не предмет проверки
  step('главный экран открылся');

  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro', { timeout: 60_000 });
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  step('Prophecy: провинция и карта Realm открылись');

  const d0 = (await day(page))!;
  expect(typeof d0).toBe('number');
  await page.keyboard.press('Backspace'); // пуск времени
  await expect.poll(async () => (await day(page)) ?? 0, { timeout: 60_000 }).toBeGreaterThan(d0);
  await page.keyboard.press('Backspace'); // пауза
  await settled(page);
  const d1 = (await day(page))!;
  step(`время идёт: прошло суток ${d1 - d0}`);

  await clickAt(page, 120, 13); // Save
  await expect(screen(page)).toHaveAttribute('data-screen', 'save');
  await settled(page);
  await clickAt(page, 400, 156 + 31); // число: строка второго слота
  const name = await page.evaluate(() => (window as never as { theo: { shell: { saveName: string } } }).theo.shell.saveName);
  expect(name).toBeTruthy();
  await clickAt(page, 364, 330); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await settled(page);
  step(`сохранение записано: «${name}»`);

  await page.reload(); // файлы игры и сохранение — уже из хранилища браузера
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await page.evaluate(() => { (window as never as { theo: { videos: { queue: unknown[] } } }).theo.videos.queue.length = 0; });
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await settled(page);
  expect((await slots(page))[1]).toBe(name);
  await clickAt(page, 400, 156 + 31);
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  expect(await day(page)).toBe(d1);
  step('загрузка после перезагрузки страницы: та же дата');
  expect(errors).toEqual([]);
  step('готово: ошибок страницы нет');
});
