// Этап 80, замечание человека 50 (stages/80-feedback-17/out/research.md): «в Transportation Panel у списка людей каравана
// бегунок прокрутки нарисован, но не берётся». Путь человека на /play.html, классика и веб-режим: лаборатория
// built/fb80-caravan-scroll (у города 25 отряд из 15 каст — портреты не влезают в область 0x1fc) → «сохранить .tsg» →
// /play.html: Load → слот 1 → Realm → щелчок по отряду (выделить), второй — Transportation Panel → мышью тащить бегунок
// ползунка людей (как у оригинала: cVODragBox — нажать в бегунке, вести, отпустить); щелчок по дорожке и клавиши — ничего;
// веб-режим — ещё колесо над людьми (модификация, out/differences.md); классика — колесо ничего не делает; Exit и снова —
// у края. Прокрутка — по крючку theo (только чтение) и снимкам. В конце — сохранение человека save02 (отряд 0, 3 касты —
// влезают: бегунок во всю дорожку, хода нет, как у оригинала), если файл есть.
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const UNIT_AT = { x: 423, y: 355 }, UNIT_H02 = { x: 337, y: 357 }; // число: отряд у города 25 (поля 10, 11 + (0, 30)); отряд 0 save02
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
// окно 656×509 по центру картинки (72, 46): ползунок cVOSlider (0x47, 0x16f), бегунок (+2, +2), точка взятия (6, 4)
const KNOB = { x: 72 + 0x47 + 2 + 6, y: 46 + 0x16f + 2 + 4 }; // число: см. выше
const OVER = { x: 72 + 0x48 + 150, y: 46 + 0x17f + 30 }; // число: над портретами cClient (0x48, 0x17f)
const EXIT = { x: 72 + 300 + 20, y: 46 + 0x1dd + 8 }; // число: кнопка Exit (0x12c, 0x1dd)

type Pos = { scroll: number; thumb: number } | null;
type Theo = { theo: { shell: { realmPanels?: { trade?: { scroll: number; thumb: number } | null } } } };
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
/** Точка картинки 800×600 по центру кадра (меню, загрузка, окна Realm) → точка страницы. */
async function picPt(page: Page, x: number, y: number) {
  const w = await canvasW(page);
  return framePoint(page, { x: x + (w - 800) / 2, y }); // число: картинка 800
}
async function clickPage(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
const pos = (page: Page): Promise<Pos> => page.evaluate(() => { const t = (window as never as Theo).theo.shell.realmPanels?.trade; return t ? { scroll: t.scroll, thumb: t.thumb } : null; });

async function loadAndTrade(page: Page, info: TestInfo, web: boolean, tsg?: string, at = UNIT_AT) {
  let file = tsg;
  if (!file) {
    await page.goto(`/?view=play&state=built/fb80-caravan-scroll&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText('открыто: built/fb80-caravan-scroll', { timeout: 180_000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    file = info.outputPath(dl.suggestedFilename());
    await dl.saveAs(file);
  }
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', web ? 'web' : 'classic');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickPage(page, await picPt(page, 43, 291)); // Load
  await ready(page, 'load', 30_000);
  await clickPage(page, await picPt(page, 400, 156)); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  const u = await framePoint(page, await realmPoint(page, at.x, at.y));
  await clickPage(page, u); // выделить
  await page.waitForTimeout(300); // число: мс
  await clickPage(page, u); // Transportation Panel
  await expect.poll(() => pos(page)).toEqual({ scroll: 0, thumb: 0 });
  await page.waitForTimeout(300); // число: мс — кадр окна
}

/** Тащить бегунок мышью: нажать в бегунке (thumb — его место), вести вправо шагами на dx, отпустить. */
async function drag(page: Page, thumb: number, dx: number) {
  const a = await picPt(page, KNOB.x + thumb, KNOB.y), b = await picPt(page, KNOB.x + thumb + dx, KNOB.y);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.move(b.x, b.y, { steps: 8 }); await page.waitForTimeout(200); // число: шагов движения, мс
  await page.mouse.up(); await page.waitForTimeout(200); // число: мс
}

for (const web of [false, true]) {
  test(`замечание 50 (${web ? 'веб-режим' : 'классика'}): люди каравана в Transportation Panel прокручиваются бегунком${web ? ' и колесом' : ''}`, async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await loadAndTrade(page, info, web);
    await page.screenshot({ path: info.outputPath(`trade-${web ? 'web' : 'classic'}-0.png`) });
    // щелчок по дорожке правее бегунка и клавиши — ничего (как у оригинала)
    await clickPage(page, await picPt(page, 640, KNOB.y)); // число: дорожка правее бегунка (бегунок 388 пикс.)
    for (const k of ['ArrowRight', 'PageDown', 'End']) await page.keyboard.press(k);
    await page.waitForTimeout(200); // число: мс
    expect(await pos(page)).toEqual({ scroll: 0, thumb: 0 });
    await drag(page, 0, 40); // число: пикс. кадра
    const s = (await pos(page))!;
    expect(s.thumb).toBe(40);
    expect(s.scroll).toBe(Math.trunc(((Math.trunc((40 * 0xffff) / 117) & 0xffff) * 153) / 0xffff)); // число: GetXX (ход 117) · Notify (наибольшее 153)
    await page.screenshot({ path: info.outputPath(`trade-${web ? 'web' : 'classic'}-drag.png`) });
    await drag(page, 40, 400); // число: за правый край
    expect(await pos(page)).toEqual({ scroll: 153, thumb: 117 }); // число: наибольшее значение, полный ход
    // колесо: веб — портрет (44 пикс.) за щелчок над людьми; классика — ничего
    const o = await picPt(page, OVER.x, OVER.y);
    await page.mouse.move(o.x, o.y); await page.waitForTimeout(100); // число: мс
    await page.mouse.wheel(0, -100); await page.waitForTimeout(300); // число: щелчок колеса вверх (100 пикс.), мс
    if (web) expect((await pos(page))!.scroll).toBe(153 - 44); // число: портрет pap4
    else expect(await pos(page)).toEqual({ scroll: 153, thumb: 117 });
    if (web) {
      for (let k = 0; k < 6; k++) await page.mouse.wheel(0, -100); // число: щелчков вверх
      await page.waitForTimeout(300); // число: мс
      expect(await pos(page)).toEqual({ scroll: 0, thumb: 0 });
    }
    await page.screenshot({ path: info.outputPath(`trade-${web ? 'web' : 'classic'}-wheel.png`) });
    // Exit — закрыть; снова открыть — у края
    await drag(page, (await pos(page))!.thumb, 30); // число: пикс.
    expect((await pos(page))!.scroll).toBeGreaterThan(0);
    await clickPage(page, await picPt(page, EXIT.x, EXIT.y));
    await expect.poll(() => pos(page)).toBe(null);
    const u = await framePoint(page, await realmPoint(page, UNIT_AT.x, UNIT_AT.y));
    await clickPage(page, u);
    await page.waitForTimeout(300); // число: мс
    if ((await pos(page)) === null) await clickPage(page, u); // после Exit отряд может остаться выделенным — тогда хватает одного щелчка
    await expect.poll(() => pos(page)).toEqual({ scroll: 0, thumb: 0 });
    expect(errors).toEqual([]);
  });
}

// Сохранение человека save02 (work/human-saves, в git нет — без него тест пропущен): у отряда 0 три касты — портреты
// влезают в область, бегунок во всю дорожку, перетаскивание ничего не сдвигает (у оригинала так же: ход 0).
const HUMAN_SAVE02 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save02.tsg`;
test('замечание 50 (веб-режим, сохранение человека save02, отряд 0): 3 касты — хода нет', async ({ page }, info) => {
  test.skip(!existsSync(HUMAN_SAVE02), 'нет сохранения человека');
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadAndTrade(page, info, true, HUMAN_SAVE02, UNIT_H02);
  await drag(page, 0, 100); // число: пикс.
  expect(await pos(page)).toEqual({ scroll: 0, thumb: 0 });
  await page.screenshot({ path: info.outputPath('trade-save02-web.png') });
  expect(errors).toEqual([]);
});
