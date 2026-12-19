// Этап 78, замечание человека 49 (stages/78-feedback-16/out/research-49.md): «в просмотре зданий и юнитов Province Info
// скроллинг не работает». Путь человека на /play.html, классика и веб-режим: лаборатория built/fb78-info-scroll (25: построек
// и каст больше, чем видно) → «сохранить .tsg» → /play.html: Load → слот 1 → Realm → правый щелчок по 25 → клавиша i →
// мышью тащить бегунок списка построек и списка людей (как у оригинала: cVODragBox — нажать в бегунке, вести, отпустить);
// веб-режим — ещё колесо над списками (модификация, out/differences-49.md); классика — колесо ничего не делает. Прокрутка —
// по крючку theo (только чтение) и снимкам. В конце — сохранение человека save02 (провинция 25), если файл есть.
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = 25; // число: Halls of Freedom
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
// бегунки списков в картинке Info 800×600: FUN_0808c640 (0x29, 100) / (0x1a1, 100) + cVOSlider (2, 2) + кольцо 2; середина по
// ширине (13 / 2) и точка взятия на 6 ниже верха бегунка
const KNOB = [{ x: 0x29 + 2 + 2 + 6, y: 100 + 2 + 2 + 6 }, { x: 0x1a1 + 2 + 2 + 6, y: 100 + 2 + 2 + 6 }]; // число: см. выше
const OVER = [{ x: 0x29 + 0x13 + 60, y: 150 }, { x: 0x1a1 + 0x13 + 60, y: 150 }]; // число: над значками списков

type Sc = { value: number; thumb: number }[];
type Theo = { theo: { frameWidth(): number; shell: { screen: string; prov?: { panels?: { info?: boolean; infoScroll?: Sc | null } } } } };
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
/** Точка картинки 800×600 по центру кадра (меню, загрузка, Province Info) → точка страницы. */
async function picPt(page: Page, x: number, y: number) {
  const w = await canvasW(page);
  return framePoint(page, { x: x + (w - 800) / 2, y }); // число: картинка 800
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
const scroll = (page: Page): Promise<Sc> => page.evaluate(() => (window as never as Theo).theo.shell.prov?.panels?.infoScroll ?? [{ value: 0, thumb: 0 }, { value: 0, thumb: 0 }]);
const infoOpen = (page: Page) => page.evaluate(() => !!(window as never as Theo).theo.shell.prov?.panels?.info);

async function loadAndInfo(page: Page, info: TestInfo, web: boolean, tsg?: string) {
  let file = tsg;
  if (!file) {
    await page.goto(`/?view=play&state=built/fb78-info-scroll&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText('открыто: built/fb78-info-scroll', { timeout: 180_000 });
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
  await clickPage(page, await framePoint(page, await realmPoint(page, PROV_AT.x, PROV_AT.y)), 'right');
  await ready(page, 'game', 90_000);
  await entered(page, HOME);
  await untilFrames(page, 6);
  await page.keyboard.press('i');
  await expect.poll(() => infoOpen(page)).toBe(true);
  await page.waitForTimeout(300); // число: мс — кадр Info
}

/** Тащить бегунок списка i мышью: нажать в бегунке, вести вниз шагами на dy, отпустить. */
async function drag(page: Page, i: number, dy: number) {
  const a = await picPt(page, KNOB[i]!.x, KNOB[i]!.y), b = await picPt(page, KNOB[i]!.x, KNOB[i]!.y + dy);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.move(b.x, b.y, { steps: 8 }); await page.waitForTimeout(200); // число: шагов движения, мс
  await page.mouse.up(); await page.waitForTimeout(200); // число: мс
}

for (const web of [false, true]) {
  test(`замечание 49 (${web ? 'веб-режим' : 'классика'}): списки построек и людей Province Info прокручиваются бегунком${web ? ' и колесом' : ''}`, async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await loadAndInfo(page, info, web);
    expect(await scroll(page)).toEqual([{ value: 0, thumb: 0 }, { value: 0, thumb: 0 }]);
    await page.screenshot({ path: info.outputPath(`info-${web ? 'web' : 'classic'}-0.png`) });
    // щелчок по дорожке ниже бегунка — ничего (как у оригинала)
    await clickPage(page, await picPt(page, KNOB[0]!.x, 100 + 2 + 0x88)); // число: низ дорожки
    expect((await scroll(page))[0]).toEqual({ value: 0, thumb: 0 });
    for (const i of [0, 1]) {
      await drag(page, i, 20); // число: пикс. кадра
      const s = (await scroll(page))[i]!;
      expect(s.thumb, `список ${i}`).toBe(20);
      expect(s.value, `список ${i}`).toBeGreaterThan(0);
      await page.screenshot({ path: info.outputPath(`info-${web ? 'web' : 'classic'}-drag${i}.png`) });
    }
    // колесо: веб — ряд за щелчок над списком (вверх — назад); классика — ничего
    const before = await scroll(page);
    const o = await picPt(page, OVER[0]!.x, OVER[0]!.y);
    await page.mouse.move(o.x, o.y); await page.waitForTimeout(100); // число: мс
    await page.mouse.wheel(0, 100); await page.waitForTimeout(300); // число: щелчок колеса (100 пикс.), мс
    const after = await scroll(page);
    if (web) expect(after[0]!.value).toBe(before[0]!.value + 0x26); // число: ряд списка
    else expect(after).toEqual(before);
    if (web) {
      for (let k = 0; k < 8; k++) await page.mouse.wheel(0, -100); // число: щелчков вверх
      await page.waitForTimeout(300); // число: мс
      expect((await scroll(page))[0]).toEqual({ value: 0, thumb: 0 });
    }
    await page.screenshot({ path: info.outputPath(`info-${web ? 'web' : 'classic'}-wheel.png`) });
    // Return — закрыть; i — снова вверху
    await page.keyboard.press('Enter');
    await expect.poll(() => infoOpen(page)).toBe(false);
    await page.keyboard.press('i');
    await expect.poll(() => infoOpen(page)).toBe(true);
    expect(await scroll(page)).toEqual([{ value: 0, thumb: 0 }, { value: 0, thumb: 0 }]);
    expect(errors).toEqual([]);
  });
}

// Сохранение человека save02 (work/human-saves, в git нет — без него тест пропущен): в 25 — 15 видов построек (5 рядов) и
// 11 каст (4 ряда). Веб-режим (как играет человек): бегунок построек до конца, колесо над людьми.
const HUMAN_SAVE02 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save02.tsg`;
test('замечание 49 (веб-режим, сохранение человека save02, пр. 25): бегунок построек до конца, колесо над людьми', async ({ page }, info) => {
  test.skip(!existsSync(HUMAN_SAVE02), 'нет сохранения человека');
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadAndInfo(page, info, true, HUMAN_SAVE02);
  await drag(page, 0, 300); // число: за нижний край
  const s = await scroll(page);
  expect(s[0]!.value).toBeGreaterThan(0);
  const o = await picPt(page, OVER[1]!.x, OVER[1]!.y);
  await page.mouse.move(o.x, o.y); await page.waitForTimeout(100); // число: мс
  await page.mouse.wheel(0, 100); await page.waitForTimeout(300); // число: щелчок колеса
  expect((await scroll(page))[1]!.value).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath('info-save02-web.png') });
  expect(errors).toEqual([]);
});
