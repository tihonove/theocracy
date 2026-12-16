// Этап 66, замечание 32 (stages/66-feedback-14/out/research-32.md): экран итогов боя (cVOBattleStat, своя картинка 800×600)
// без чужих полос. Бой, кончившийся выходом из провинции (shellToRealm), оставляет окно итогов над экраном Realm; до правки
// веб-режим рисовал его широким Realm: строки верхней и нижней полос Realm резались (cuts) и раздвигались камнем полос, по
// бокам — камень Realm. Теперь итоги боя — слой center: картинка 800 по центру как есть, поля чёрные (как у прочих экранов со
// своим фоном, этап 62).
// Проверка пикселями canvas #screen: середина [cx, cx + 800) — ровно кадр 800 приложения (theo.frame, RGB565), вне её — 0.
// 1) Живой путь (веб, 1920×1080): лаборатория built/fb35-m1-won → .tsg → Load → вход в 19 → Ok окон миссии → итоги боя.
// 2) Размеры окна (веб: 1280×720, 1920×1080, 2560×1080, 1366×768, 1500×850; классика) × победа/поражение × над провинцией и
//    над Realm — окно ставится в оболочку через theo (только вид; так же его ставит session.ts по событию battleEnd). Тем же
//    способом — прочие экраны со своим фоном (этап 62): меню, заставка Prophecy, конец партии (испанцы, ацтеки, YOU WIN) над
//    Realm. Остальные экраны перечня (Province Info, окно построений, Load/Save, брифинг, титры) — в Node:
//    tests/feedback-60-27-screens.test.ts (тот же признак: вне картинки — эталон, середина — кадр 800).
// Проект dev (сервер VITE_PLAY_MODE=classic — режим задан адресом) и playwright.fb66.config.ts. Снимки — SHOTS66=<каталог>.
import { expect as expect0, test, type Page } from '@playwright/test';
import { entered, fillShown, ready } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс
const SHOTS = process.env.SHOTS66;
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
type Stat = { victory: boolean; cols: number[][] };
type Theo = { theo: { shell: { screen: string; realmPanels?: unknown; windows?: { battleStat?: Stat | null } | null }; missionWins: { modal: boolean };
  frame: { width: number; height: number; px: Uint16Array } } };

const frameW = (page: Page): Promise<number> => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await frameW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
/** Щелчок в точке картинки 800 (x, y) — с её сдвигом cx в широком кадре. */
async function clickPic(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const cx = ((await frameW(page)) - 800) / 2, p = await pt(page, x + cx, y); // число: картинка 800
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  await page.mouse.down({ button }); await page.mouse.up({ button }); await page.waitForTimeout(200);
}
/** Canvas против кадра 800 приложения: середина — отличных пикселей (RGB565 обратно из RGBA), вне её — не чёрных; по строкам
 *  верхних и нижних 60 отдельно (там были полосы). */
const check = (page: Page) => page.locator('#screen').evaluate(c => {
  const cv = c as HTMLCanvasElement, W = cv.width, H = cv.height, d = cv.getContext('2d')!.getImageData(0, 0, W, H).data;
  const f = (window as never as Theo).theo.frame, cx = (W - f.width) / 2;
  let mid = 0, edge = 0, side = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; // число: RGBA
    if (x < cx || x >= cx + f.width) { if (d[i] | d[i + 1] | d[i + 2]) side++; continue; }
    const v = ((d[i] >> 3) << 11) | ((d[i + 1] >> 2) << 5) | (d[i + 2] >> 3); // число: RGB888 → 565 (обратно frameToRgba)
    if (v !== f.px[y * f.width + x - cx]) { mid++; if (y < 60 || y >= H - 60) edge++; } // число: строки полос Realm (f1 до ~55, d1 с ~545)
  }
  return { W, H, mid, edge, side };
});
/** Показан кадр с окном: две смены кадра страницы после ввода. */
const shown = (page: Page) => page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

/** Новая партия Prophecy → провинция 25 (заставка Ok); на меню и заставке — `at(имя)`. */
async function toProvince(page: Page, mode: 'web' | 'classic', at: (name: string) => Promise<void>) {
  await page.goto(`/play.html?mute&${mode}`);
  await ready(page, 'menu');
  await fillShown(page);
  await clickPic(page, 600, 580); await shown(page); // число: курсор в картинку (мимо кнопок)
  await at('menu');
  await clickPic(page, 60, 261); await ready(page, 'intro'); // число: Prophecy
  await shown(page);
  await at('intro');
  await clickPic(page, 464, 537); await ready(page, 'game'); // число: Ok заставки
  await entered(page, 25); // число: провинция 25
}
/** Окно итогов боя в оболочку (как session.ts по battleEnd); realm — как shellToRealm: экран Realm, окно остаётся. */
const openStat = (page: Page, victory: boolean, realm: boolean) => page.evaluate(([victory, realm]) => {
  const t = (window as never as Theo).theo, cols = [[1, 12, 30, 4, 5, 6, 1], [1, 10, 20, 4, 5, 6, 1], [0, 3, 25, 0, 0, 0, 0], [0, victory ? 0 : 3, victory ? 0 : 9, 0, 0, 0, 0]];
  t.shell = { ...t.shell, ...(realm ? { screen: 'realm', province: null, prov: null, realmPanels: undefined } : {}), windows: { battleStat: { victory, cols } } } as never;
}, [victory, realm] as const);

test('живой путь (веб 1920×1080): бой за 19 кончился — итоги боя без чужих полос, поля чёрные', async ({ page }, info) => {
  test.setTimeout(400_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`/?view=play&state=built/fb35-m1-won&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fb35-m1-won', { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);

  await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно
  await page.goto('/play.html?mute&web');
  await ready(page, 'menu');
  expect(await frameW(page)).toBe(1066); // число: кадр окна 1920×1080 (этап 53)
  await fillShown(page);
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickPic(page, 43, 291); // Load
  await clickPic(page, 400, 156); // слот 1
  await ready(page, 'realm', 30_000);
  await clickPic(page, 400, 327, 'right'); // город 19 — вход
  await ready(page, 'game', 90_000);
  let stat: { screen: string } | null = null;
  for (let k = 0; k < 240 && !stat; k++) { // число: предел шагов по 0,5 с
    const l = await page.evaluate(() => { const t = (window as never as Theo).theo; return { screen: t.shell.screen, stat: !!t.shell.windows?.battleStat, modal: t.missionWins.modal }; });
    if (l.stat) { stat = l; break; }
    if (l.modal) await clickPic(page, 463, 537); // Ok окна миссии (входа, итога)
    else await page.waitForTimeout(500);
  }
  expect(stat, 'окно итогов боя').not.toBeNull();
  await clickPic(page, 400, 590, 'left').catch(() => {}); // курсор в картинку (щелчок мимо кнопки Ok)
  await shown(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/live-web-1920x1080-bstat-${stat!.screen}.png` });
  expect(await check(page)).toEqual({ W: 1066, H: 600, mid: 0, edge: 0, side: 0 }); // число: кадр
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => !!(window as never as Theo).theo.shell.windows?.battleStat)).toBe(false);
  expect(errors).toEqual([]);
});

const SIZES = [[1280, 720, 1066], [1920, 1080, 1066], [2560, 1080, 1422], [1366, 768, 1066], [1500, 850, 1058]] as const; // число: окно и W (этап 53)
for (const [mode, sizes] of [['web', SIZES], ['classic', [[1280, 720, 800], [1366, 768, 800]]]] as const) {
  for (const [vw, vh, W] of sizes) {
    test(`${mode} ${vw}×${vh}: итоги боя (победа, поражение; над провинцией и над Realm) — середина = кадр 800, поля чёрные`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: vw, height: vh });
      const at = async (screen: string) => {
        const name = `${mode}-${vw}x${vh}-${screen}`;
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
        expect(await check(page), name).toEqual({ W, H: 600, mid: 0, edge: 0, side: 0 }); // число: кадр
      };
      await toProvince(page, mode, at);
      expect(await frameW(page)).toBe(W);
      for (const realm of [false, true]) for (const victory of [true, false]) {
        await openStat(page, victory, realm);
        await shown(page);
        await at(`bstat-${victory ? 'victory' : 'defeat'}-${realm ? 'realm' : 'province'}`);
      }
      // прочие экраны со своим фоном поверх Realm (перечень этапа 62): конец партии — испанцы, ацтеки, YOU WIN
      await page.evaluate(() => { const t = (window as never as Theo).theo; t.shell = { ...t.shell, windows: undefined } as never; });
      for (const [code, screen] of [[0, 'gameover-spain'], [1, 'gameover-aztec'], [2, 'gameover-win']] as const) { // число: коды конца партии (gameover.ts)
        await page.evaluate(c => { const t = (window as never as { theo: { openGameOver(c: number): void } }).theo; t.openGameOver(c); }, code);
        await expect.poll(() => page.evaluate(() => !!(window as never as { theo: { gameOver: unknown } }).theo.gameOver)).toBe(true);
        await page.evaluate(() => (window as never as { theo: { settled(): Promise<void> } }).theo.settled());
        await shown(page); await shown(page);
        await at(screen);
        await page.evaluate(() => { (window as never as { theo: { gameOver: unknown } }).theo.gameOver = null; });
      }
    });
  }
}
