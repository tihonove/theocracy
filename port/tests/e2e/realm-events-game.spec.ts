// Этап 68 (замечание 35): сообщения о событиях на Realm в браузере. Лаборатория — вид realm-events на состояниях каталога;
// /play.html?classic и ?web (окно 1920×1080, широкий Realm) — сообщение в очереди ядра (команда realmMsgPost, как шлёт оболочка
// по событию такта) → кнопка письма и строка в полосе (у левого края), клавиша l — окно Message History по центру, щелчок по
// строке — вход в провинцию 25, выход — сообщение прочитано, провинция гаснет; живой путь (?classic) — время пущено, сообщение
// о провинции игрока приходит само из события экономики. Проект `dev`; ожидания — по состоянию страницы.
import { expect as expect0, test, type Page } from '@playwright/test';
import { entered, ready, settled } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс
type Theo = { theo: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROV = 25; // число: Halls of Freedom
const LETTER = { x: 170, y: 579 }; // число: кнопка письма (view/realm/letter.ts LETTER_AT)
const WIN = { x: 121, y: 91 }; // число: окно Message History по центру кадра 800
const ROW_Y = WIN.y + 0x32 + 4; // число: первая строка списка (окно + 0x32) + середина строки

async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickAt(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); }
/** RGB пикселя canvas. */
const pixel = (page: Page, x: number, y: number): Promise<number[]> => page.locator('#screen').evaluate((c, [x, y]) => [...(c as HTMLCanvasElement).getContext('2d')!.getImageData(x, y, 1, 1).data.slice(0, 3)], [x, y]); // число: RGB
const frameW = (page: Page): Promise<number> => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
const realm = (page: Page) => page.evaluate(() => { const r = (window as never as Theo).theo.game.state.save.game.realm; return { n: r.msgBar.lists[0].length, letter: r.msgBar.letterButton, count: r.provinces.items[25].msgCount }; });
const hist = (page: Page) => page.evaluate(() => !!(window as never as Theo).theo.shell.realmPanels?.msgHist);

test('лаборатория: realm-events — строка, кнопка письма, окно; ticks=601 — истекло', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  for (const [q, want] of [['state=built/re-starving', /сообщений 1.*кнопка письма 1.*мерцают 25×1/], ['state=built/re-many&hist=1', /сообщений 24.*окно открыто/],
    ['state=built/re-starving&ticks=601', /сообщений 0.*кнопка письма 0.*мерцают —/], ['state=built/re-debug', /кнопка письма 0/]] as const) {
    await page.goto(`/?view=realm-events&${q}`, { timeout: 60_000 });
    await expect(page.locator('#frame-status')).toContainText(want, { timeout: 60_000 });
  }
  expect(errors).toEqual([]);
});

for (const mode of ['classic', 'web'] as const) {
  test(`/play.html?${mode}: сообщение → кнопка письма и строка, l — окно, щелчок — вход в 25, выход — прочитано`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (mode === 'web') await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно
    await page.goto(`/play.html?mute&${mode}`);
    await ready(page, 'menu');
    const W = await frameW(page), cx = (W - 800) >> 1;
    expect(W, 'ширина кадра').toBe(mode === 'web' ? 1066 : 800); // число: кадр 1920×1080 (этап 53)
    await clickAt(page, cx + 60, 261); await ready(page, 'intro'); // число: Prophecy
    await clickAt(page, cx + 464, 537); await ready(page, 'game'); // число: Ok заставки
    await entered(page, PROV);
    await page.keyboard.press('Escape');
    await ready(page, 'realm', 60_000);
    await settled(page);
    const bar0 = await pixel(page, LETTER.x + 12, LETTER.y + 8); // число: середина кнопки (полоса — у левого края и в вебе)
    await page.evaluate(() => (window as never as Theo).theo.game.runner.send({ type: 'realmMsgPost', msg: { type: 1, flag: 0, left: 6000, history: 1, text: 'Halls of Freedom: Unemployed workers', extra: [0, 25, 0, 0, 1] } })); // число: cProvMsg провинции 25, срок 6000
    await expect.poll(async () => { const r = await realm(page); return r.letter === 1 && r.count >= 1; }).toBe(true);
    // кадр рисуется по такту страницы: ждём его опросом (два requestAnimationFrame в веб-режиме иногда раньше кадра — тест мигал 1 из 3)
    await expect.poll(() => pixel(page, LETTER.x + 12, LETTER.y + 8), { message: 'кнопка письма нарисована' }).not.toEqual(bar0); // число: середина кнопки
    await page.keyboard.press('l');
    await expect.poll(() => hist(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => hist(page)).toBe(false);
    await clickAt(page, LETTER.x + 12, LETTER.y + 8); // число: кнопка письма
    await expect.poll(() => hist(page)).toBe(true);
    await clickAt(page, cx + WIN.x + 100, ROW_Y); // число: строка сообщения в окне по центру
    await ready(page, 'game', 60_000);
    await entered(page, PROV);
    await page.keyboard.press('Escape');
    await ready(page, 'realm', 60_000);
    await expect.poll(() => realm(page)).toMatchObject({ count: 0 });
    expect(errors).toEqual([]);
  });
}

test('/play.html?classic: живой путь — событие экономики само даёт сообщение (без realmMsgPost): кнопка письма, счётчик, текст', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/play.html?mute&classic');
  await ready(page, 'menu');
  await clickAt(page, 60, 261); await ready(page, 'intro'); // число: Prophecy
  await clickAt(page, 464, 537); await ready(page, 'game'); // число: Ok заставки
  await entered(page, PROV);
  await page.keyboard.press('Escape');
  await ready(page, 'realm', 60_000);
  await settled(page);
  await page.evaluate(() => { const r = (window as never as Theo).theo.game.runner; r.send({ type: 'timeScale', value: 100 }); r.send({ type: 'resume' }); }); // число: ползунок времени до упора
  const live = () => page.evaluate(() => {
    const t = (window as never as Theo).theo, g = t.game.state.save.game, r = g.realm;
    const m = r.msgBar.lists[0].find((x: { type: number; extra: number[] }) => x.type === 1 && r.provinces.items[x.extra[1]].owner === g.playerTribe); // число: cProvMsg
    return m ? { text: m.text as string, letter: r.msgBar.letterButton as number, count: r.provinces.items[m.extra[1]].msgCount as number } : null;
  });
  let got: Awaited<ReturnType<typeof live>> = null;
  await expect.poll(async () => (got = await live()) !== null, { timeout: 120_000 }).toBe(true); // число: мс
  const m = got!;
  expect(m.letter, 'кнопка письма').toBe(1);
  expect(m.count, 'счётчик провинции').toBeGreaterThan(0);
  expect(m.text, 'текст из english.sdb').toMatch(/^[A-Z][\w ']+: [A-Z]/);
  expect(errors).toEqual([]);
});
