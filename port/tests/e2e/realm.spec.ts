// Кусок Б (этап 6): Realm и экраны Load/Save на странице игры и в лаборатории. Цепочка: Prophecy → Ok (провинция 25) →
// Escape → Realm → Save → слот 1 → Ok (имя — дата) → Exit → меню → Load → слот 1 → Realm. Сохранения — IndexedDB.
import { expect, test, type Page } from '@playwright/test';
import { entered, settled } from './helpers/wait.ts';

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600;
  await page.mouse.move(px, py);
  await page.waitForTimeout(150);
  await page.mouse.down({ button });
  await page.waitForTimeout(100);
  await page.mouse.up({ button });
  await page.waitForTimeout(150);
}
const screen = (page: Page) => page.locator('#state');

test('Realm: вход, правый клик по провинции, Save в слот, Load из меню', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261);
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537);
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await entered(page, 25); // этап 54: data-screen=game ставится до входа ядра (старт партии и файлы карты — в очереди)
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await clickAt(page, 421, 352, 'right'); // своя провинция
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await entered(page, 25); // этап 54: то же — вход с загрузкой файлов идёт в очереди страницы
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await clickAt(page, 120, 13); // Save
  await expect(screen(page)).toHaveAttribute('data-screen', 'save');
  await clickAt(page, 400, 156); // слот 1 → окно имени
  await clickAt(page, 364, 330); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await clickAt(page, 94, 14); // Exit
  await clickAt(page, 366, 332); // Yes окна выхода cVOExit (этап 14)
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await clickAt(page, 400, 156);
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  expect(errors).toEqual([]);
});

test('лаборатория: виды realm, save, load открываются с состоянием init', async ({ page }) => {
  for (const v of ['realm', 'save', 'load']) {
    await page.goto(`/?view=${v}&state=init`);
    await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', v, { timeout: 30_000 });
  }
});
