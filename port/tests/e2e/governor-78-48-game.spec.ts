// Этап 78, замечание человека 48 (stages/78-feedback-16/out/research-48.md) — вводом на /play.html (мышь и клавиши, как играет
// человек), классика и веб-режим: «назначаю губернатора и ставлю стройку — в Province Info ползунка строителей нет, пока не
// выйти-зайти». Путь: новая партия → щелчок по дворцу → Governor (купить) → i → кнопка наместника (включить) → Escape →
// b → Farm1 → щелчок по карте (стройка) → i: ползунок работы 7 (стройка) в окне работ есть сразу. До правки этапа 78 (открытие
// Province Info не звало Governor_Run) — Job.unk10 работы 7 = 0, строки нет до выхода из провинции.
// Крючки theo / __theo — только чтение.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, untilFrames } from './helpers/wait.ts';
import { framePoint } from './helpers/realm.ts';

const HOME = 25, FARM1 = 0, BUILD_JOB = 7; // число: Halls of Freedom; тип Farm1 (BUILDING_TYPES); работа 7 — стройка
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
// Точки карты — как tests/e2e/economy-panels-game.spec.ts (классика, камера новой партии V0): дворец и место Farm1 (клетка
// (44, 83), проверка места пропускает), щелчок постановки — ниже на полрамки Farm1 (105, placeCellUnder).
const PALACE_AT = { x: 320, y: 282 }, FARM_AT = { x: 635, y: 540 }, FARM_DY = 105; // число: точки кадра классики при V0
const GOVERNOR_BUY = { x: 0x12 + 50, y: 30 + 0x1ab + 10 }; // число: palace.ts — кнопка Governor (0x12, 0x1ab) боковой панели (x от её левого края)
const GRID_FARM1 = { x: 0x32 + 0x1a, y: 36 + 0x17 }; // число: сетка построек — рамка (1, 0) (x от левого края панели)
const INFO_GOVERNOR = { x: 0x2d + 27, y: 0xf7 + 16 }; // число: info-windows.ts GOVERNOR_BTN (0x2d, 0xf7), govern0.raw 55×33
const JOB_ROW = (k: number) => ({ x: 0x1e, y: 0x11b + k * 0x1d, w: 0x55, h: 13 }); // число: JOB_WIN (0x1e, 0x11b), шаг 0x1d, бегунок 13

type J = { type: number; unk10: number; value: number };
type Look = { view: { x: number; y: number }; info: boolean; side: string | undefined; sel: number | null; governorOn: number; jobs: J[];
  buildings: { index: number; type: number; underConstruction: number }[]; W: number };
const look = (page: Page): Promise<Look> => page.evaluate(home => {
  type P = { governorOn: number; jobs: J[]; buildings: { index: number; type: number; underConstruction: number }[] };
  const t = (window as never as { theo: { frameWidth(): number; shell: { prov: { view: { x: number; y: number }; selectedBuilding: number | null;
    panels?: { info: boolean; side: { child: string } } } | null }; game: { state: { save: { game: { realm: { provinces: { items: P[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[home]!, pr = t.shell.prov!;
  return { view: { ...pr.view }, info: !!pr.panels?.info, side: pr.panels?.side.child, sel: pr.selectedBuilding, governorOn: p.governorOn,
    jobs: p.jobs.map(j => ({ type: j.type, unk10: j.unk10, value: j.value })), buildings: p.buildings.map(b => ({ index: b.index, type: b.type, underConstruction: b.underConstruction })),
    W: t.frameWidth() };
}, HOME);

async function clickPage(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
/** Меню и заставка — картинка 800×600 по центру кадра. */
async function clickPic(page: Page, x: number, y: number) {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  await clickPage(page, await framePoint(page, { x: x + (w - 800) / 2, y })); // число: картинка 800
}
/** Боковая панель — у правого края кадра (x от её левого края, 640 в классике). */
async function clickPanel(page: Page, p: { x: number; y: number }) {
  const w = (await look(page)).W;
  await clickPage(page, await framePoint(page, { x: w - 160 + p.x, y: p.y })); // число: ширина боковой панели 160
}
const V0 = { x: 3549, y: 1978 }; // число: камера классики при входе в 25 новой партии (theo.shell.prov.view) — точки *_AT сняты при ней
/** Точка карты, снятая в классике при камере V0, → точка кадра при текущей камере (карта — с левого края кадра; мир = кадр + камера
 *  в обоих режимах). */
async function mapPoint(page: Page, p: { x: number; y: number }) {
  const v = (await look(page)).view;
  return framePoint(page, { x: p.x - (v.x - V0.x), y: p.y - (v.y - V0.y) });
}
const press = async (page: Page, k: string) => { await page.keyboard.press(k); await page.waitForTimeout(200); }; // число: мс
/** Кадр во вложения отчёта; FB78_SHOTS=<каталог> — ещё и файлом (смотреть глазами). */
async function shot(page: Page, info: TestInfo, name: string) {
  const body = await page.locator('#screen').screenshot();
  await info.attach(name, { body, contentType: 'image/png' });
  if (process.env.FB78_SHOTS) await page.locator('#screen').screenshot({ path: `${process.env.FB78_SHOTS}/${info.title.includes('веб') ? 'web' : 'classic'}-${name}.png` });
}
/** Пиксели строки ползунка работы k окна работ Province Info (экран 800×600 по центру кадра). */
const rowPixels = (page: Page, k: number) => page.evaluate(([r]) => {
  const c = document.querySelector('#screen') as HTMLCanvasElement, x0 = (c.width - 800) / 2; // число: экран 800
  const g = c.getContext('2d')!.getImageData(x0 + r.x, r.y, r.w, r.h).data;
  return Array.from(g).join(',');
}, [JOB_ROW(k)] as const);

for (const web of [false, true]) {
  test(`замечание 48 (${web ? 'веб-режим' : 'классика'}): наместник → стройка → Province Info — ползунок строителей сразу`, async ({ page }, info) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    await expect(page.locator('#state')).toHaveAttribute('data-mode', web ? 'web' : 'classic');
    await clickPic(page, 60, 261); // Prophecy
    await ready(page, 'intro');
    await clickPic(page, 464, 537); // Ok → провинция 25
    await ready(page, 'game', 90_000);
    await page.waitForFunction(() => (window as never as { theo: { shell: { prov: { panels?: unknown } | null } } }).theo.shell.prov?.panels != null, null, { timeout: 60_000 });
    await untilFrames(page, 12);

    // 1. дворец → Governor (купить наместника)
    // щелчок по человеку у дворца выделяет человека (FUN_081e0510) — тогда ещё раз рядом, как игрок
    for (const [dx, dy] of [[0, 0], [12, -8], [-12, -8], [0, -16], [16, 4], [-16, 4]] as const) { // число: точки на картинке дворца
      await clickPage(page, await mapPoint(page, { x: PALACE_AT.x + dx, y: PALACE_AT.y + dy }));
      if ((await look(page)).side === 'bld') break;
    }
    await expect.poll(async () => (await look(page)).side, { message: 'панель дворца' }).toBe('bld');
    await expect.poll(async () => ((await page.evaluate(() => (window as never as { theo: { shell: { prov: { slide?: unknown } } } }).theo.shell.prov.slide)) ?? null)).toBeNull();
    await clickPanel(page, GOVERNOR_BUY);
    // 2. i → кнопка наместника → включён; работы 7 нет (стройки нет)
    await press(page, 'i');
    await expect.poll(async () => (await look(page)).info).toBe(true);
    await clickPic(page, INFO_GOVERNOR.x, INFO_GOVERNOR.y);
    await expect.poll(async () => (await look(page)).governorOn, { message: 'наместник включён (куплен и включён)' }).toBe(1);
    const before = await look(page);
    expect(before.jobs.find(j => j.type === BUILD_JOB)!.unk10).toBe(0);
    const emptyRow = await rowPixels(page, BUILD_JOB);
    await shot(page, info, '1-governor-on');
    await press(page, 'Escape');
    await expect.poll(async () => (await look(page)).info).toBe(false);

    // 3. b → Farm1 → щелчок по карте (прокрутка вниз курсором у края, как economy-panels-game)
    await press(page, 'b');
    await expect.poll(async () => (await look(page)).side).toBe('build');
    await expect.poll(async () => ((await page.evaluate(() => (window as never as { theo: { shell: { prov: { slide?: unknown } } } }).theo.shell.prov.slide)) ?? null)).toBeNull();
    await clickPanel(page, GRID_FARM1);
    const edge = await framePoint(page, { x: 320, y: 599 }); // число: нижний край кадра — прокрутка
    await page.mouse.move(edge.x, edge.y);
    await expect.poll(async () => (await look(page)).view.y - V0.y, { timeout: 30_000, intervals: [50] }).toBeGreaterThanOrEqual(90); // число: щелчок фермы выше края окна
    const park = await framePoint(page, { x: 320, y: 300 }); await page.mouse.move(park.x, park.y); await page.waitForTimeout(300);
    const n0 = before.buildings.length;
    await clickPage(page, await mapPoint(page, { x: FARM_AT.x, y: FARM_AT.y + FARM_DY }));
    await expect.poll(async () => (await look(page)).buildings.length, { message: 'Farm1 поставлена' }).toBe(n0 + 1);
    const farm = (await look(page)).buildings.at(-1)!;
    expect([farm.type, farm.underConstruction]).toEqual([FARM1, 1]);
    await shot(page, info, '2-built');

    // 4. i — ползунок строителей есть сразу (Governor_Run при открытии), строка 7 окна работ нарисована
    await press(page, 'i');
    await expect.poll(async () => (await look(page)).info).toBe(true);
    // этап 86 (А): под Province Info кадров провинции нет (модальный цикл оригинала) — ждём условие, а не кадры
    await expect.poll(async () => (await look(page)).jobs.find(j => j.type === BUILD_JOB)!.unk10, { message: 'работа 7 включена при открытии' }).toBe(1);
    await expect.poll(() => rowPixels(page, BUILD_JOB), { message: 'строка ползунка 7 нарисована' }).not.toBe(emptyRow);
    await shot(page, info, '3-info-after-build');
    await press(page, 'Escape');
    await expect.poll(async () => (await look(page)).info).toBe(false);
    expect(errors).toEqual([]);
  });
}
