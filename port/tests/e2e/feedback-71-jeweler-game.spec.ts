// Этап 71, замечание человека 39 (stages/71-feedback-15/out/research-39.md) — вводом на /play.html (мышь, как играет человек),
// классика и веб-режим: «юнитов „ювелир“ невозможно выделить». Лаборатория: built/<состояние> → «сохранить .tsg» → /play.html:
// Load → слот 1 → Realm → правый щелчок по 25 → провинция; левый щелчок по ювелиру (середина его рамки касты) — выделен он один
// (у оригинала так же ✅ запись x39-jeweler). Все касты рабочих и мастеров щелчком и рамкой — tests/feedback-71-jeweler.test.ts.
// В конце — сохранение человека save01 (провинция 43, 15 ювелиров без работы), если файл есть. Крючок theo — только чтение.
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = 25, JEWELER = 14; // число: Halls of Freedom; каста Kezmuves
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
/** Точка кадра (x, y) — кадр шириной canvas.width × 600 — в точку страницы. */
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
/** Точка картинки 800×600 по центру кадра (меню, загрузка). */
async function clickPic(page: Page, x: number, y: number) {
  const w = await canvasW(page);
  await clickPage(page, await framePt(page, x + (w - 800) / 2, y)); // число: картинка 800
}

type Seen = { index: number; caste: number; sx: number; sy: number };
/** Свои люди на карте (не в постройке): точка на кадре — центр клетки людей (окно карты с y = 30); выделение. Только чтение. */
const look = (page: Page, prov = HOME): Promise<{ men: Seen[]; selected: number[]; viewId: number }> => page.evaluate(home => {
  type M = { index: number; caste: number; x: number; y: number; building: number; cur: number[] };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; viewId: number; selectedMen: number[] } };
    game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } }).theo;
  const pr = t.shell.prov, l = t.game.state.save.game.realm.provinces.items[home].men[0];
  const own = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].filter(m => m.building === 0 && (m.cur[0] ?? 0) > 0);
  return {
    men: own.map(m => ({ index: m.index, caste: m.caste, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x, sy: m.y * 10 + 30 - pr.view.y })), // число: клетка людей 32 × 20 (центр), окно карты с y = 30
    selected: [...pr.selectedMen],
    viewId: pr.viewId,
  };
}, prov);

async function loadAndEnter(page: Page, info: TestInfo, id: string, web: boolean, tsg?: string, prov = HOME, at = PROV_AT) {
  let file = tsg;
  if (!file) {
    await page.goto(`/?view=play&state=built/${id}&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText(`открыто: built/${id}`, { timeout: 180_000 });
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
  await clickPic(page, 43, 291); // Load
  await ready(page, 'load', 30_000);
  await clickPic(page, 400, 156); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  await clickPage(page, await framePoint(page, await realmPoint(page, at.x, at.y)), 'right');
  await ready(page, 'game', 90_000);
  await entered(page, prov);
  await untilFrames(page, 12);
}

/** Щелчок по человеку: точка его рамки касты (FUN_080991d0 — у ювелира и рабочих [0, 4, 18, 28]: x ± 9, y −24…+3 от центра
 *  клетки) — центр рамки, (cx, cy − 10). */
const CLICK_DY = 10; // число: середина рамки рабочего по высоте над центром клетки (28/2 − 4)

for (const web of [false, true]) {
  test(`строка 39 (${web ? 'веб-режим' : 'классика'}): щелчок по ювелиру вне здания — выделен`, async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await loadAndEnter(page, info, 'fb71-jeweler-out', web);
    const a = await look(page);
    const j = a.men.find(m => m.caste === JEWELER)!;
    expect(j, 'ювелир на карте').toBeTruthy();
    await clickPage(page, await framePt(page, j.sx, j.sy - CLICK_DY));
    await untilFrames(page, 3);
    expect((await look(page)).selected).toEqual([j.index]);
    expect(errors).toEqual([]);
  });
}

// Сохранение человека save01 (work/human-saves, в git нет — без него тест пропущен): в провинции 43 пятнадцать ювелиров стоят
// у ювелирных без работы. Вход — дальний вид (камера сохранения); F1 над ювелирами — ближний; щелчок по каждому видимому.
const HUMAN_SAVE01 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save01.tsg`;
const H43 = 43, H43_AT = { x: 466, y: 438 }; // число: провинция 43; её город на карте Realm (крест town 466,418 + 20 вниз)
const H43_FAR = { x: 765, y: 135 }; // число: точка кадра дальнего вида над ювелирами (камера сохранения, веб-режим 1920×1080)
test('строка 39 (веб-режим, сохранение человека save01, пр. 43): щелчок по каждому видимому ювелиру — выделен он', async ({ page }, info) => {
  test.skip(!existsSync(HUMAN_SAVE01), 'нет сохранения человека');
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadAndEnter(page, info, '', true, HUMAN_SAVE01, H43, H43_AT);
  await page.mouse.move(...Object.values(await framePt(page, H43_FAR.x, H43_FAR.y)) as [number, number]);
  await page.waitForTimeout(200); // число: мс
  await page.keyboard.press('F1');
  await untilFrames(page, 12);
  const a = await look(page, H43);
  expect(a.viewId).toBe(0); // ближний вид
  const W = await canvasW(page);
  const js = a.men.filter(m => m.caste === JEWELER && m.sx > 20 && m.sx < W - 300 && m.sy > 60 && m.sy < 560); // число: окно карты без панели
  expect(js.length).toBeGreaterThanOrEqual(10); // число: видимых из 15
  for (const j of js) {
    await clickPage(page, await framePt(page, j.sx, j.sy - CLICK_DY));
    await untilFrames(page, 3);
    expect.soft((await look(page, H43)).selected, `№${j.index}`).toEqual([j.index]);
  }
  expect(errors).toEqual([]);
});

// Второй заход (замечание 39, слово человека: «ювелиры, которые стоят в главной провинции, почему-то не считаются моими
// юнитами»): в столице 25 его сохранения 1475 г. (save02) на земле 16 предметов (cMitemObj, каста 5, «племя» 9). Порт рисовал
// их фигуркой человека в белом (magicitem_stand.spn) — их и не выделить; у оригинала — подставка и вращающийся предмет
// (cMitemObj::vslot46 📖). Путь человека: /play.html (веб) → Load → его сохранение → Realm → 25 → F1 над предметами. На кадре
// у каждого видимого предмета — бирюзовое свечение предмета (mitem.sp0 сложением), белой фигурки нет; щелчок по предмету
// никого не выделяет; щелчок по своему человеку — выделяет.
const HUMAN_SAVE02 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save02.tsg`;
type Seen9 = { index: number; sx: number; sy: number; fx: number; fy: number; unk: number };
/** Предметы на земле в 25 (список «племени» 9): точка ближнего вида на кадре и точка дальнего вида. Только чтение. */
const items25 = (page: Page): Promise<{ items: Seen9[]; viewId: number; view: { x: number; y: number }; selected: number[] }> => page.evaluate(() => {
  type M = { index: number; caste: number; x: number; y: number; building: number; mitem?: { unk: number } };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; viewId: number; selectedMen: number[] } };
    game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } }).theo;
  const pr = t.shell.prov, l = t.game.state.save.game.realm.provinces.items[25].men[9];
  const its = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].filter(m => m.caste === 5 && m.building === 0 && m.x !== 0xffff);
  return {
    items: its.map(m => ({ index: m.index, unk: m.mitem?.unk ?? 0,
      sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x, sy: m.y * 10 + 30 - pr.view.y, // число: клетка людей 32 × 20 (центр), окно карты с y = 30
      fx: m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - pr.view.x, fy: m.y * 2 + 30 - pr.view.y })), // число: дальний вид — клетка 6 × 4 (FUN_080992d0)
    viewId: pr.viewId, view: { ...pr.view }, selected: [...pr.selectedMen],
  };
});
/** Пиксели кадра игры (RGB565) в квадрате вокруг точки — бирюзовые (свечение предмета) и белые (одежда фигурки). */
const glowAt = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const f = (window as never as { theo: { render: () => { width: number; height: number; px: Uint16Array } } }).theo.render();
  let cyan = 0, white = 0;
  for (let yy = y - 30; yy <= y + 6; yy++) for (let xx = x - 14; xx <= x + 14; xx++) { // число: квадрат над точкой
    if (xx < 0 || yy < 0 || xx >= f.width || yy >= f.height) continue;
    const v = f.px[yy * f.width + xx]!, r = (v >> 11) << 3, g = ((v >> 5) & 63) << 2, b = (v & 31) << 3; // число: RGB565
    if (g >= 150 && b >= 150 && r <= 140) cyan++; // число: бирюзовое свечение
    if (r >= 200 && g >= 200 && b >= 200) white++; // число: белое
  }
  return { cyan, white };
}, [x, y]);

test('строка 39 (веб-режим, сохранение человека save02, столица 25): предметы на земле — предметы, не «ювелиры»; не выделяются', async ({ page }, info) => {
  test.skip(!existsSync(HUMAN_SAVE02), 'нет сохранения человека');
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadAndEnter(page, info, '', true, HUMAN_SAVE02, HOME, PROV_AT);
  let a = await items25(page);
  expect(a.items.length).toBe(16); // число: предметов на земле в 25 у человека
  if (a.viewId !== 0) { // дальний вид (камера сохранения) — F1 над первым предметом
    const it = a.items.find(m => m.fx > 20 && m.fy > 40) ?? a.items[0]!;
    await page.mouse.move(...Object.values(await framePt(page, Math.max(20, it.fx), Math.max(60, it.fy))) as [number, number]);
    await page.waitForTimeout(200); // число: мс
    await page.keyboard.press('F1');
    await untilFrames(page, 12);
    a = await items25(page);
  }
  expect(a.viewId).toBe(0);
  const W = await canvasW(page);
  const vis = a.items.filter(m => m.sx > 20 && m.sx < W - 300 && m.sy > 70 && m.sy < 560); // число: окно карты без панели
  expect(vis.length).toBeGreaterThanOrEqual(5); // число: видимых из 16
  for (const m of vis) {
    const g = await glowAt(page, m.sx, m.sy);
    expect.soft(g.cyan, `№${m.index}: свечение предмета`).toBeGreaterThan(20); // число: пикселей
    await clickPage(page, await framePt(page, m.sx, m.sy - 6)); // число: середина предмета
    await untilFrames(page, 3);
    expect.soft((await items25(page)).selected, `№${m.index}: щелчок по предмету`).toEqual([]);
  }
  expect(errors).toEqual([]);
});
