// Этап 85, замечание 56 (stages/85-char-info/out/research.md): окно Character Info — путь человека на /play.html (мышь и клавиши),
// классика и веб-режим. Prophecy → Ok → провинция 25: щелчок по командиру 1612 — выделен; щелчок по портрету в правой панели —
// окно (по центру картинки 800: классика — (40, 55), веб — со сдвигом (fw − 800) / 2); Close — закрыто; c — окно, Escape — закрыто;
// c, пробел — закрыто, боковая панель на месте; группа (Alt+s — все мечники) — c не открывает. Щелчок попадает туда, где нарисовано:
// Close — по месту кнопки в кадре своего режима. Крючок theo — только чтение (кадр render(), оболочка, люди).
import { expect, test, type Page } from '@playwright/test';
import { entered, ready, untilFrames } from './helpers/wait.ts';

const HOME = 25, COMMANDER = 1612; // число: провинция; Comm1 новой партии
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const PORTRAIT = { x: 676, y: 240 }; // число: середина портрета (655, 210) 44×60 — кадр A03 эталона (боковая панель у правого края)
const CLOSE = { x: 317, y: 521 }; // число: Close (290, 509) 55×25 — кадр A08 эталона (картинка 800)
const WIN = { x: 40, y: 55, w: 563, h: 486 }; // число: окно cVOCharPanel (0x28, 0x37), alapos.raw 563×486

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickAt(page: Page, x: number, y: number) {
  const p = await framePt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
async function clickPic(page: Page, x: number, y: number) { const w = await canvasW(page); await clickAt(page, x + (w - 800) / 2, y); } // число: картинка 800

type Seen = { fw: number; panel: boolean; sel: number[]; open: number | null; man: { sx: number; sy: number; walking: boolean } | null; win: number[] };
/** Что видно: выделение, открыто ли окно (чьё), место командира в кадре (ближний вид: клетка 32×20, окно карты с y = 30), выборка
 *  пикселей прямоугольника окна (картинка 800 по центру кадра). */
const see = (page: Page): Promise<Seen> => page.evaluate(([home, idx, w]) => {
  type M = { index: number; x: number; y: number; building: number; doing: number };
  const t = (window as never as { theo: {
    shell: { prov: { view: { x: number; y: number }; fw?: number; panel: boolean; selectedMen: number[] }; windows?: { charPanel?: { man: number } | null } };
    game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } };
    render(): { width: number; px: Uint16Array } } }).theo;
  const pr = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[home];
  const m = p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]).find(x => x.index === idx && x.building === 0);
  const f = t.render(), fw = f.width, cx = (fw - 800) / 2; // число: картинка 800 по центру
  const win: number[] = [];
  for (let y = w.y + 20; y < w.y + w.h - 20; y += 16) for (let x = w.x + 40; x < w.x + w.w - 40; x += 16) win.push(f.px[y * fw + x + cx]); // число: шаг выборки, отступ от рамки
  return { fw, panel: pr.panel, sel: [...pr.selectedMen], open: t.shell.windows?.charPanel?.man ?? null,
    man: m ? { sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x, sy: m.y * 10 + 30 - pr.view.y, walking: m.doing === 1 } : null, win }; // число: клетка 32×20, окно с y = 30; doing 1 — идёт
}, [HOME, COMMANDER, WIN] as const);
const differ = (a: number[], b: number[]) => a.reduce((s, v, i) => s + (v !== b[i] ? 1 : 0), 0);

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
  if (!(await see(page)).panel) { await page.keyboard.press('Space'); await page.waitForTimeout(1500); } // число: мс — выезд панели
  expect((await see(page)).panel).toBe(true);
}
/** Щелчок по командиру (тело — на 15 пикс. выше ног), пока не выделен. */
async function selectCommander(page: Page) {
  for (let i = 0; i < 6; i++) { // число: попыток (идущий сдвигается)
    const s = await see(page);
    expect(s.man).not.toBeNull();
    await clickAt(page, s.man!.sx, s.man!.sy - 15); // число: 15 пикс. выше ног
    await page.waitForTimeout(300); // число: мс — выделение трубой до кадра провинции
    if ((await see(page)).sel.join() === String(COMMANDER)) return;
  }
  expect((await see(page)).sel).toEqual([COMMANDER]);
}

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: портрет → окно Character Info → Close; c → Escape; c → пробел; группа — нет`, async ({ page }) => {
    await newGame(page, web);
    await selectCommander(page);
    const fw = (await see(page)).fw, dx = fw - 800; // боковая панель — у правого края кадра
    if (web) expect(fw).toBeGreaterThan(800); else expect(fw).toBe(800); // число: кадр оригинала
    const closed = (await see(page)).win;
    // щелчок по портрету — окно; в его прямоугольнике — окно, не карта
    await clickAt(page, PORTRAIT.x + dx, PORTRAIT.y);
    await expect.poll(async () => (await see(page)).open).toBe(COMMANDER);
    await page.waitForTimeout(300); // число: мс — догрузка портрета
    const shown = (await see(page)).win;
    expect(differ(shown, closed), 'окно нарисовано на месте').toBeGreaterThan(shown.length * 0.9); // число: почти вся выборка
    // модально: щелчок по карте рядом (вне окна) не меняет выделения
    await clickPic(page, 20, 300); // число: точка карты левее окна
    expect((await see(page)).sel).toEqual([COMMANDER]);
    await clickPic(page, CLOSE.x, CLOSE.y);
    await expect.poll(async () => (await see(page)).open).toBeNull();
    // c — окно, Escape — закрыть (не выход в Realm)
    await page.keyboard.press('c');
    await expect.poll(async () => (await see(page)).open).toBe(COMMANDER);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await see(page)).open).toBeNull();
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game');
    // c — окно, пробел — закрыть; боковая панель на месте
    await page.keyboard.press('c');
    await expect.poll(async () => (await see(page)).open).toBe(COMMANDER);
    await page.keyboard.press('Space');
    await expect.poll(async () => (await see(page)).open).toBeNull();
    await page.waitForTimeout(500); // число: мс
    expect((await see(page)).panel).toBe(true);
    // группа: Alt+s — все мечники; c — окна нет
    await page.keyboard.press('Alt+s');
    await expect.poll(async () => (await see(page)).sel.length).toBeGreaterThan(1);
    await page.waitForTimeout(500); // число: мс — панель группы появляется с кадром провинции после выделения («труба»)
    await page.keyboard.press('c');
    await page.waitForTimeout(500); // число: мс
    expect((await see(page)).open).toBeNull();
  });
}
