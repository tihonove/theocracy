// Этап 76, замечание человека 46 (stages/76-pyramid-priest/out/research-commander.md) — вводом на /play.html, как играет
// человек, классика и веб-режим: новая партия Prophecy → провинция 25 → щелчок по лучнику → кнопка «повысить» панели одного
// (cVOMotePanel (0x17, 6) под портретом, сообщение 0xd → труба 0x23) → лучник стал командиром Comm1 (каста 10) с тем же
// номером, в панели — «Commander». До правки команда уходила в такт без исполнителя (unhandled). Крючок theo — только чтение.
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';

const HOME = 25, ARCHER = 6, COMM1 = 10; // число: провинция; касты
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
// кнопка «повысить» в кадре 800×600 (классика): боковая панель (0x280, 0x1e) + панель людей (0, 0x89) + cVOMotePanel (0, 0x85)
// + кнопка (0x17, 6); щелчок — внутрь картинки promote0.raw (+8, +8) ❓ размер кнопки
const PROMOTE_AT = { x: 0x280 + 0x17 + 8, y: 0x1e + 0x89 + 0x85 + 6 + 8 }; // число: см. выше (view/panels/province/man.ts MAN_BUTTONS)

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickFrame(page: Page, x: number, y: number) {
  const p = await framePt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
/** Точка картинки 800×600 по центру кадра (меню, вступление). */
const clickPic = async (page: Page, x: number, y: number) => clickFrame(page, x + ((await canvasW(page)) - 800) / 2, y); // число: картинка 800

type M = { index: number; caste: number; x: number; y: number; building: number; cur: number[]; heroId?: number };
type Theo = { theo: { shell: { prov: { view: { x: number; y: number }; selectedMen: number[]; panel: boolean; slide?: number } }; log: { type: string; command?: { type: string; order?: string } }[];
  game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } };

/** Лучник-одиночка вне постройки в середине окна карты: точка на кадре — середина рамки над центром клетки. */
const pickArcher = (page: Page, w: number) => page.evaluate(([home, caste, w]) => {
  const t = (window as never as Theo).theo, v = t.shell.prov.view;
  const l = t.game.state.save.game.realm.provinces.items[home].men[0];
  return l.singles.filter(m => m.caste === caste && m.building === 0 && (m.cur[0] ?? 0) > 0)
    .map(m => ({ index: m.index, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, sy: m.y * 10 + 30 - v.y - 10 })) // число: клетка 32×20, окно карты с y = 30; рамка выше центра
    .find(p => p.sx > 150 && p.sx < w - 250 && p.sy > 150 && p.sy < 450) ?? null; // число: подальше от краёв и панели
}, [HOME, ARCHER, w] as const);
const manOf = (page: Page, i: number) => page.evaluate(([home, i]) => {
  const l = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[home].men[0];
  const m = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].find(x => x.index === i && (x.cur[0] ?? 0) > 0);
  return m ? { caste: m.caste, heroId: m.heroId } : null;
}, [HOME, i] as const);

for (const web of [false, true]) {
  test(`замечание 46 (${web ? 'веб-режим' : 'классика'}): лучник → «повысить» → командир`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    await clickPic(page, 60, 261); // Prophecy
    await ready(page, 'intro', 30_000);
    await clickPic(page, 464, 537); // Ok → провинция 25
    await ready(page, 'game', 90_000);
    await page.waitForFunction(() => !!(window as never as Theo).theo.shell.prov, null, { timeout: 60_000 });
    // боковая панель после «Ok» скрыта — показать пробелом (кнопка sp, FUN_080bf160 — выезд), как человек
    if (!(await page.evaluate(() => (window as never as Theo).theo.shell.prov.panel))) await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => { const c = (window as never as Theo).theo.shell.prov; return c.panel && !c.slide; })).toBe(true);
    const w = await canvasW(page);
    const a = await pickArcher(page, w);
    expect(a, 'лучник в окне карты').not.toBeNull();
    await clickFrame(page, a!.sx, a!.sy);
    await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen)).toEqual([a!.index]);
    await clickFrame(page, PROMOTE_AT.x + (w - 800), PROMOTE_AT.y); // число: боковая панель — у правого края кадра
    const sent = () => page.evaluate(() => (window as never as Theo).theo.log.some(x => x.type === 'command' && x.command?.type === 'menOrder' && x.command.order === 'promote'));
    await expect.poll(sent, { timeout: 10_000 }).toBe(true);
    await expect.poll(() => manOf(page, a!.index), { timeout: 30_000 }).toEqual({ caste: COMM1, heroId: ARCHER });
    // выделение по номеру — повышенный остаётся выделенным, панель одного показывает уже Comm1 ✅ (запись эталона P1, этап 76 out/research-commander.md)
    await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen)).toEqual([a!.index]);
    await page.waitForTimeout(500); // число: мс — кадр панели
    await page.screenshot({ path: test.info().outputPath(`promote-${web ? 'web' : 'classic'}.png`) }); // глазами: в панели «Commander»
    expect(errors).toEqual([]);
  });
}
