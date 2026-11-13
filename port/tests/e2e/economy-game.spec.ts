// /play.html с настоящей экономикой по умолчанию (этап 7, кусок Г): Prophecy → Ok → провинция → Escape → Realm →
// BackSpace (пуск) → дни идут, еда убывает → BackSpace (пауза). ?modules=economy=stub — экономика выключена.
import { expect, test, type Page } from '@playwright/test';

async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600;
  await page.mouse.move(px, py); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
}
type Theo = { modules(): Record<string, string> | null; province(i: number): { stock: number[]; people: number } | null; day(): number | null };
const theo = <K extends keyof Theo>(page: Page, m: K, ...args: unknown[]) =>
  page.evaluate(([m, args]) => (window as never as Record<string, Record<string, (...a: unknown[]) => unknown>>).__theo[m as string](...(args as unknown[])), [m, args] as const) as Promise<ReturnType<Theo[K]>>;
const screen = (page: Page) => page.locator('#state');

async function toRealm(page: Page, url: string) {
  await page.goto(url);
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
}

test('play.html: экономика оригинала по умолчанию — дни идут, еда убывает', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await toRealm(page, '/play.html');
  expect((await theo(page, 'modules'))!.economy).toBe('original');
  const d0 = (await theo(page, 'day'))!, p0 = (await theo(page, 'province', 25))!;
  await page.keyboard.press('Backspace'); // пуск
  await page.waitForFunction(d => ((window as never as { __theo: Theo }).__theo.day() ?? 0) >= d + 4, d0, { timeout: 30_000 });
  await page.keyboard.press('Backspace'); // пауза
  const p1 = (await theo(page, 'province', 25))!;
  expect(p1.stock[0] + p1.stock[1]).toBeLessThan(p0.stock[0] + p0.stock[1]); // кукуруза + мясо
  expect(errors).toEqual([]);
});

test('play.html?modules=economy=stub: дни идут, запасы стоят', async ({ page }) => {
  await toRealm(page, '/play.html?modules=economy=stub');
  expect((await theo(page, 'modules'))!.economy).toBe('stub');
  const d0 = (await theo(page, 'day'))!, p0 = (await theo(page, 'province', 25))!;
  await page.keyboard.press('Backspace');
  await page.waitForFunction(d => ((window as never as { __theo: Theo }).__theo.day() ?? 0) >= d + 3, d0, { timeout: 30_000 });
  await page.keyboard.press('Backspace');
  expect((await theo(page, 'province', 25))!.stock).toEqual(p0.stock);
});
