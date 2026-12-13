// Этап 53, кусок 6 (кр. 10): вывод кадра страницы (main.ts: тот же кадр — не выводится; иначе frameToRgba всего кадра и один
// putImageData) — на canvas ровно то же, что app.render(): пиксели canvas = 565 → RGBA кадра (⌊v·255/31⌋, ⌊v·255/63⌋) в меню,
// после входа в провинцию, посреди прокрутки (кадр меняется весь), после неё и после движения курсора. Пробовали вывод только
// сменившихся пикселей и строк (dirty-rect) — в браузере не быстрее (perf.md), не оставлен; спек — страж любой такой правки.
// Запуск: npx playwright test -c playwright.wide53.config.ts wide-present
import { expect, test, type Page } from '@playwright/test';
import { fillShown } from './helpers/wait.ts';

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: высота кадра; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}

/** Разных пикселей canvas и app.render() (в одном вызове страницы — между кадрами rAF, состояние то же). */
const mismatch = (page: Page) => page.evaluate(() => {
  const app = (window as never as { theo: { render(): { width: number; height: number; px: Uint16Array } } }).theo;
  const f = app.render(), c = document.getElementById('screen') as HTMLCanvasElement;
  if (c.width !== f.width || c.height !== f.height) return -1;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < f.px.length; i++) {
    const v = f.px[i], r = Math.floor((v >> 11) * 255 / 31), g = Math.floor(((v >> 5) & 63) * 255 / 63), b = Math.floor((v & 31) * 255 / 31); // число: 565
    if (d[4 * i] !== r || d[4 * i + 1] !== g || d[4 * i + 2] !== b || d[4 * i + 3] !== 255) n++; // число: RGBA
  }
  return n;
});

test('1920×1080 (W 1066): canvas = app.render() — после входа, посреди прокрутки, после неё, после движения курсора', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно кр. 10
  await page.goto('/play.html?mute&web');
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: W
  await fillShown(page); // этап 60: бока меню — камень, он собирается асинхронно; сверяем, когда страница его уже вывела
  expect(await mismatch(page)).toBe(0); // меню: картинка по центру и заполнитель
  const cx = (1066 - 800) / 2; // число: картинка 800 по центру
  // меню неподвижно: курсор в нижней половине картинки меняет только строки ниже середины кадра (вывод, сверяющий лишь начало
  // кадра, отстанет)
  const sb = (await page.locator('#screen').boundingBox())!, k = sb.height / 600; // число: высота кадра
  for (const [x, y] of [[400, 450], [430, 480], [460, 520]] as const) { // число: точки картинки 800×600
    await page.mouse.move(sb.x + (cx + x) * k, sb.y + y * k); await page.waitForTimeout(150); // число: мс
    expect(await mismatch(page)).toBe(0);
  }
  await clickAt(page, cx + 60, 261); // Prophecy
  await expect(st).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, cx + 464, 537); // Ok заставки → провинция 25
  await expect(st).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 60_000 });
  await page.waitForTimeout(1500); // число: мс — догрузка
  expect(await mismatch(page)).toBe(0);
  const view = () => page.evaluate(() => (window as never as { theo: { shell: { prov: { view: { x: number; y: number } } } } }).theo.shell.prov.view.x);
  const x0 = await view();
  await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowDown');
  let during = 0;
  for (let k = 0; k < 6; k++) { await page.waitForTimeout(120); during += await mismatch(page); } // число: проверок посреди прокрутки; мс
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown');
  expect(during).toBe(0);
  expect(await view()).toBeGreaterThan(x0); // камера шла
  await page.waitForTimeout(500); // число: мс — затухание
  expect(await mismatch(page)).toBe(0);
  const b = (await page.locator('#screen').boundingBox())!;
  // последние — курсор в нижней половине кадра: меняются только строки ниже середины (вывод, сверяющий лишь начало кадра, отстанет)
  for (const [x, y] of [[0.3, 0.4], [0.31, 0.42], [0.5, 0.5], [0.3, 0.8], [0.32, 0.82], [0.7, 0.86]] as const) { // число: доли окна — курсор над картой
    await page.mouse.move(b.x + x * b.width, b.y + y * b.height); await page.waitForTimeout(100); // число: мс
    expect(await mismatch(page)).toBe(0);
  }
  expect(errors).toEqual([]);
});
