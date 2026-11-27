// Этап 30, К5: путь человека «до победы и титров» в браузере — только то, что доступно человеку: кнопки страниц, мышь,
// клавиши, выбор файла (node-двойник — tests/playthrough/win-path.test.ts). Крючок theo — только чтение (экран, окно, титры).
// 1) Лаборатория: late/win (сохранение эталона перед 6-й высадкой испанцев, этап 28) → «сохранить .tsg» (скачивание).
// 2) /play.html: «свой .tsg в слот» → слот 1; меню Load → слот 1 → Realm; Backspace — пуск времени.
// 3) 6-я высадка → окно YOU WIN (код 2) → Ok мышью → 9 картинок титров (Space) → главное меню.
// Нужен work/28-verify-late/scenes/win/before.tsg (его раздаёт дев-сервер); нет — тест пропускается.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const WORK = process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');
const BEFORE = join(WORK, '28-verify-late/scenes/win/before.tsg');
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original'; // как how-to-run этапа 28

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600);
  await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(250);
}
type T = { credits: { index: number } | null; gameOver: { code: number } | null; game: { state: { save: { game: { realm: { day: number } } } } } | null };
const theo = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: T }).theo;
  return { credits: t.credits?.index ?? null, gameOver: t.gameOver?.code ?? null, day: t.game?.state.save.game.realm.day ?? null };
});
const screen = (page: Page) => page.locator('#state');

test.skip(!existsSync(BEFORE), `нет ${BEFORE} (stages/28-verify-late/out/how-to-run.md)`);

test('late/win: лаборатория «сохранить .tsg» → /play.html свой .tsg → Load → время → YOU WIN → Ok → титры → меню', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // 1) лаборатория
  await page.goto(`/?view=play&state=late/win&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: late/win', { timeout: 60_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(dl.suggestedFilename()).toBe('late-win-t0.tsg');
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);

  // 2) страница игры: файл в слот, Load
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toHaveText('late-win-t0.tsg → слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  const day0 = (await theo(page)).day;
  await page.waitForTimeout(2000); // число: 2 с — время заперто до пуска
  expect((await theo(page)).day).toBe(day0);
  await page.keyboard.press('Backspace'); // пуск

  // 3) победа и титры
  await expect.poll(async () => (await theo(page)).gameOver, { timeout: 60_000 }).toBe(2); // число: код YOU WIN
  await page.waitForTimeout(1000); // число: свиток окна пошёл
  await clickAt(page, 464, 537); // Ok окна YOU WIN (426,515) 76×45
  expect(await theo(page)).toMatchObject({ credits: 0, gameOver: null });
  for (let i = 1; i < 9; i++) { // число: картинки 2…9
    await page.keyboard.press('Space'); await page.waitForTimeout(200);
    expect((await theo(page)).credits).toBe(i);
  }
  await page.keyboard.press('Space');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 10_000 });
  expect(await theo(page)).toEqual({ credits: null, gameOver: null, day: null });
  expect(errors).toEqual([]);
});
