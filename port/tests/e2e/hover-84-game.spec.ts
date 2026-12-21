// Этап 84, замечание 55 (stages/84-feedback-21/out/research.md): рамка человека под курсором и блок его сведений в правой панели
// — путь человека на /play.html (мышь), классика и веб-режим. Prophecy → Ok → провинция 25: курсор на командира 1612 — рамка
// 20×30 цветом 0xff3030 (кадр приложения, RGB565) и блок в панели (PanelUi.hover); увёл курсор — ни рамки, ни блока. Враг:
// лаборатория built/fb84-foe → «сохранить .tsg» → Load → 25; щелчок по своему мечнику, курсор на враге — рамка на враге и
// курсор-меч. Веб: после прокрутки камеры и после смены размера окна рамка — на человеке (по его месту в кадре).
// Крючок theo — только чтение (кадр render(), камера, люди, hoverNow(), panelCtx(), provPointerOf()).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const HOME = 25, COMMANDER = 1612, OWN = 1643, FOE = 1645; // число: провинция; Comm1 новой партии; свой мечник и враг built/hit-foe
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm
const WEB = { width: 1920, height: 1080 }, WEB2 = { width: 1400, height: 900 }; // число: окна веб-режима
const BLUE565 = (6 << 11) | (12 << 5) | 31; // число: 0xff3030 → R 0x30, G 0x30, B 0xff в 565
const ALL = 'economy=original,combat=original,magic=original,realm=original,missions=original,sound=original'; // без ИИ: враг стоит

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
async function clickPic(page: Page, x: number, y: number) {
  const w = await canvasW(page);
  await clickPage(page, await framePt(page, x + (w - 800) / 2, y)); // число: картинка 800
}

type Seen = { fw: number; panel: boolean; man: { sx: number; sy: number; walking: boolean } | null; hover: { man: number | null; building: number | null };
  ui: { man: number | null; building: number | null } | null; pointer: string | null; blue: number; perim: number; rect: { x: number; y: number; w: number; h: number } | null;
  box: { x: number; y: number; w: number; h: number } | null; panelTop: number[] };
/** Что видно: место человека `idx` в кадре (ближний вид: центр клетки 32×20, окно карты с y = 30), кто под курсором, синие
 *  пиксели на периметре его рамки 20×30 (MAN_RECTS: x − 10, y − 26) и во всём окне карты, верх панели людей (0…0x89). */
const see = (page: Page, idx: number): Promise<Seen> => page.evaluate(([home, idx, blue]) => {
  type M = { index: number; x: number; y: number; building: number; doing: number };
  const t = (window as never as { theo: {
    shell: { prov: { view: { x: number; y: number }; fw?: number; panel: boolean } };
    game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } };
    render(): { width: number; px: Uint16Array }; hoverNow(): { man: { index: number } | null; building: { index: number } | null };
    panelCtx(): { ui: { hover?: { man: number | null; building: number | null } } } | null; provPointerOf(s: unknown): string | null } }).theo;
  const pr = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[home];
  const all = p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]);
  const m = all.find(x => x.index === idx && x.building === 0);
  const f = t.render(), fw = f.width;
  const man = m ? { sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x, sy: m.y * 10 + 30 - pr.view.y, walking: m.doing === 1 } : null; // число: клетка 32×20, окно с y = 30; doing 1 — идёт
  const rect = man ? { x: man.sx - 10, y: man.sy - 26, w: 20, h: 30 } : null; // число: MAN_RECTS мечника / Comm1 [0, 4, 20, 30]
  let perim = 0;
  if (rect) for (let x = rect.x; x < rect.x + rect.w; x++) for (let y = rect.y; y < rect.y + rect.h; y++) {
    if (x !== rect.x && x !== rect.x + rect.w - 1 && y !== rect.y && y !== rect.y + rect.h - 1) continue;
    if (x >= 0 && x < fw && y >= 30 && y < 576 && f.px[y * fw + x] === blue) perim++; // число: окно карты y 30…575
  }
  const winW = fw - (pr.panel ? 160 : 0); // число: панель 0xa0
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 30; y < 576; y++) for (let x = 0; x < winW; x++) if (f.px[y * fw + x] === blue) { // число: окно карты
    n++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  const box = n ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null;
  const top: number[] = [];
  for (let y = 30; y < 30 + 0x89; y += 4) for (let x = winW; x < winW + 160; x += 4) top.push(f.px[y * fw + x]); // число: блок (0, 0, 0xa0×0x89) панели, шаг 4
  const h = t.hoverNow();
  return { fw, panel: pr.panel, man, hover: { man: h.man?.index ?? null, building: h.building?.index ?? null }, ui: t.panelCtx()?.ui.hover ?? null,
    pointer: t.provPointerOf(t.shell), blue: n, perim, rect, box, panelTop: top };
}, [HOME, idx, BLUE565] as const);
const differ = (a: number[], b: number[]) => a.reduce((s, v, i) => s + (v !== b[i] ? 1 : 0), 0);

/** Курсор на тело человека (центр − 15): ждём, пока он окажется под курсором (идущий — сдвиг; до 10 попыток). */
async function hoverOn(page: Page, idx: number): Promise<Seen> {
  let s = await see(page, idx);
  for (let i = 0; i < 10; i++) { // число: попыток
    expect(s.man, `человек ${idx} на карте`).not.toBeNull();
    await page.mouse.move(...Object.values(await framePt(page, s.man!.sx, s.man!.sy - 15)) as [number, number]); // число: 15 пикс. выше ног
    await page.waitForTimeout(200); // число: мс
    s = await see(page, idx);
    if (s.hover.man === idx && !s.man!.walking) return s;
  }
  return s;
}
async function openPanel(page: Page) {
  if (!(await see(page, COMMANDER)).panel) { await page.keyboard.press('Space'); await page.waitForTimeout(1500); } // число: мс — выезд панели
  expect((await see(page, COMMANDER)).panel).toBe(true);
}
async function newGame(page: Page, web: boolean) {
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', web ? 'web' : 'classic');
  await clickPic(page, 60, 261); // Prophecy
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Enter'); // Ok заставки → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await entered(page, HOME);
  await untilFrames(page, 6);
}
/** Состояние лаборатории → .tsg → /play.html Load → слот 1 → правый щелчок по 25. */
async function loadState(page: Page, info: TestInfo, id: string, web: boolean) {
  await page.goto(`/?view=play&state=built/${id}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${id}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickPic(page, 43, 291); // Load
  await ready(page, 'load', 30_000);
  await clickPic(page, 400, 156); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  await clickPage(page, await framePoint(page, await realmPoint(page, PROV_AT.x, PROV_AT.y)), 'right');
  await ready(page, 'game', 90_000);
  await entered(page, HOME);
  await untilFrames(page, 6);
}
/** Рамка на человеке и блок: синие пиксели окна карты — рамка 20×30 (крайние) у человека, почти весь периметр (часть может
 *  закрыть курсор); стоит — ровно на месте клетки (perim), идёт — со сдвигом идущего (до 32 пикс. от клетки, FUN_080997e0). */
function expectOutlined(s: Seen, idx: number, empty: number[] | null, what: string) {
  expect(s.hover.man, `${what}: под курсором`).toBe(idx);
  expect(s.ui, `${what}: блок (PanelUi.hover)`).toEqual({ man: idx, building: null });
  expect(s.box, `${what}: синяя рамка в кадре`).not.toBeNull();
  expect([s.box!.w, s.box!.h], `${what}: рамка 20×30 (${JSON.stringify(s.box)}, человек ${JSON.stringify(s.man)})`).toEqual([20, 30]); // число: MAN_RECTS
  expect(s.blue, `${what}: периметр рамки`).toBeGreaterThanOrEqual(60); // число: из 96 периметра — часть под курсором
  expect(Math.abs(s.box!.x - s.rect!.x) <= 32 && Math.abs(s.box!.y - s.rect!.y) <= 20, `${what}: рамка у человека`).toBe(true); // число: вектор шага ≤ (32, 20)
  if (!s.man!.walking) expect(s.perim, `${what}: стоящий — рамка ровно на клетке`).toBe(s.blue);
  if (empty) expect(differ(s.panelTop, empty), `${what}: блок в панели`).toBeGreaterThan(100); // число: выборка шагом 4 — блок cVOManInfo
}

for (const web of [false, true]) {
  test(`${web ? 'веб' : 'классика'}: курсор на своём — рамка и блок; увёл — нет; ${web ? 'прокрутка и размер окна' : ''}`, async ({ page }, info) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await newGame(page, web);
    await openPanel(page);
    await page.mouse.move(...Object.values(await framePt(page, 20, 590)) as [number, number]); // число: нижняя полоса — никого
    await page.waitForTimeout(300); // число: мс
    const empty = await see(page, COMMANDER);
    expect(empty.hover).toEqual({ man: null, building: null });
    expect(empty.blue).toBe(0);
    const on = await hoverOn(page, COMMANDER);
    await page.locator('#screen').screenshot({ path: info.outputPath('hover.png') });
    expectOutlined(on, COMMANDER, empty.panelTop, 'на командире');
    // увёл курсор — ни рамки, ни блока
    await page.mouse.move(...Object.values(await framePt(page, 20, 590)) as [number, number]); // число: нижняя полоса
    await page.waitForTimeout(300); // число: мс
    const off = await see(page, COMMANDER);
    expect(off.hover).toEqual({ man: null, building: null });
    expect(off.ui).toEqual({ man: null, building: null });
    expect(off.blue).toBe(0);
    expect(differ(off.panelTop, empty.panelTop)).toBe(0);
    if (web) {
      // прокрутка камеры (стрелка, плавная) — рамка на человеке на новом месте
      const v0 = on.man!;
      await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(400); await page.keyboard.up('ArrowLeft'); // число: мс
      await page.waitForTimeout(800); // число: мс — докатилась
      const moved = await hoverOn(page, COMMANDER);
      expect(moved.man!.sx, 'камера сдвинулась').not.toBe(v0.sx);
      expectOutlined(moved, COMMANDER, null, 'после прокрутки');
      await page.locator('#screen').screenshot({ path: info.outputPath('hover-scrolled.png') });
      // другой размер окна
      await page.setViewportSize(WEB2);
      await page.waitForTimeout(1000); // число: мс
      const resized = await hoverOn(page, COMMANDER);
      expect(resized.fw, 'ширина кадра сменилась').not.toBe(on.fw);
      expectOutlined(resized, COMMANDER, null, 'после смены размера окна');
      await page.locator('#screen').screenshot({ path: info.outputPath('hover-resized.png') });
    }
    expect(errors).toEqual([]);
  });

  test(`${web ? 'веб' : 'классика'}: выделен свой, курсор на враге — рамка на враге и курсор-меч`, async ({ page }, info) => {
    test.setTimeout(420_000);
    await loadState(page, info, 'fb84-foe', web);
    await openPanel(page);
    const own = await see(page, OWN);
    await clickPage(page, await framePt(page, own.man!.sx, own.man!.sy - 15)); // число: тело своего мечника — выделить
    await expect.poll(async () => page.evaluate(() => (window as never as { theo: { shell: { prov: { selectedMen: number[] } } } }).theo.shell.prov.selectedMen)).toEqual([OWN]);
    await untilFrames(page, 2);
    const s = await hoverOn(page, FOE);
    await page.locator('#screen').screenshot({ path: info.outputPath('foe.png') });
    expectOutlined(s, FOE, null, 'на враге');
    expect(s.pointer).toBe('attack');
  });
}
