// Этап 105, замечание человека 71 — вводом на /play.html, как играет человек: классика, веб-режим, веб на весь экран.
// Новая партия → провинция 25 → Alt+h (герой), Shift+Alt+f (мечники, копейщики, лучники), кнопка GROUP → t (окно строя: лучник
// в разметке) → t → Alt+h, Alt+пробел (камера) → щелчок по лучнику отряда → «повысить» → t → ряд героя в списке командиров:
// повышенного нет ни в отряде, ни в клетках сеток героя. До правки его номер оставался в клетках (combat/capture.ts).
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';

const HOME = 25, ARCHER = 6, COMM1 = 10, HERO = 768; // число: провинция; касты; номер героя новой партии
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const PROMOTE_AT = { x: 0x280 + 0x17 + 8, y: 0x1e + 0x89 + 0x85 + 6 + 8 }; // число: «повысить» (tests/e2e/promote-46-game.spec.ts)
const GROUP_AT = { x: 720, y: 446 }; // число: GROUP: (0xd, 0x109) в (0, 0x89) панели людей (640, 30), gug.raw 135×29
const ROW = { x: 693, y: 187, dy: 0x2e }; // число: ряды командиров окна строя (клиент (671, 167), шаг 0x2e)

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function clickFrame(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  await page.mouse.move(b.x + (x + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: высота кадра; мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
/** Точка картинки 800×600 по центру кадра (меню, вступление, окно строя). */
const clickPic = async (page: Page, x: number, y: number) => clickFrame(page, x + ((await canvasW(page)) - 800) / 2, y); // число: картинка 800

type M = { index: number; caste: number; x: number; y: number; building: number; doing: number; cur: number[]; grids?: { cells: number[][] } | null };
type Theo = { theo: { shell: { team?: { leader: number } | null; prov: { view: { x: number; y: number }; selectedMen: number[]; panel: boolean; slide?: number } };
  game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } };

/** Отряд героя: состав, клетки 4 сеток с номером `i`, каста `i`. */
const teamOf = (page: Page, i: number) => page.evaluate(([home, hero, i]) => {
  const l = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[home].men[0];
  const g = l.groups.find(x => x.leader.index === hero)!;
  const m = [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles].find(x => x.index === i);
  return { size: g.members.length, member: g.members.some(x => x.index === i), caste: m?.caste ?? -1,
    cells: (g.leader.grids?.cells ?? []).flatMap((c, k) => c.flatMap((v, n) => (v === i ? [`${k}:${n}`] : []))) };
}, [HOME, HERO, i] as const);
const pickMember = (page: Page, w: number) => page.evaluate(([home, hero, caste, w]) => {
  const t = (window as never as Theo).theo, v = t.shell.prov.view;
  const g = t.game.state.save.game.realm.provinces.items[home].men[0].groups.find(x => x.leader.index === hero)!;
  return g.members.filter(m => m.caste === caste && m.building === 0 && (m.cur[0] ?? 0) > 0)
    .map(m => ({ index: m.index, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, sy: m.y * 10 + 30 - v.y - 10 })) // число: клетка 32×20, окно карты с y = 30
    .filter(p => p.sx > 60 && p.sx < w - 200 && p.sy > 60 && p.sy < 540); // число: не у краёв и не под панелью
}, [HOME, HERO, ARCHER, w] as const);
const selected = (page: Page) => page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen);
const leader = (page: Page) => page.evaluate(() => (window as never as Theo).theo.shell.team?.leader ?? -1);

for (const mode of ['classic', 'web', 'web-full'] as const) {
  test(`замечание 71 (${mode}): лучник отряда → командир → t: в разметке отряда его нет`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (mode !== 'classic') await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${mode === 'classic' ? 'classic' : 'web'}`);
    await ready(page, 'menu');
    await clickPic(page, 60, 261); // число: Prophecy
    await ready(page, 'intro', 30_000);
    await clickPic(page, 464, 537); // число: Ok → провинция 25
    await ready(page, 'game', 90_000);
    await page.waitForFunction(() => !!(window as never as Theo).theo.shell.prov, null, { timeout: 60_000 });
    if (mode === 'web-full') {
      await page.evaluate(() => document.documentElement.requestFullscreen());
      await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    }
    if (!(await page.evaluate(() => (window as never as Theo).theo.shell.prov.panel))) await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => { const c = (window as never as Theo).theo.shell.prov; return c.panel && !c.slide; })).toBe(true);
    await page.keyboard.press('Alt+KeyH');
    await expect.poll(() => selected(page)).toEqual([HERO]);
    await page.keyboard.press('Shift+Alt+KeyF');
    await expect.poll(async () => (await selected(page)).length).toBeGreaterThan(10); // число: 42 бойца новой партии
    await page.waitForTimeout(500); // число: мс — панель людей перерисована
    await clickFrame(page, GROUP_AT.x + ((await canvasW(page)) - 800), GROUP_AT.y); // число: боковая панель — у правого края
    await expect.poll(async () => (await teamOf(page, 0)).size).toBeGreaterThan(10); // число: отряд собран
    await page.waitForTimeout(6000); // число: мс — строй собирается у героя
    await page.keyboard.press('Alt+KeyH');
    await page.keyboard.press('Alt+Space');
    await page.waitForTimeout(500); // число: мс
    // лучник отряда щелчком: люди рядом перекрывают друг друга — берётся первый, кого щелчок выделил
    let a = 0;
    const w = await canvasW(page);
    for (const p of await pickMember(page, w)) {
      await clickFrame(page, p.sx, p.sy);
      const s = await selected(page);
      if (s.length === 1 && s[0] === p.index) { a = p.index; break; }
    }
    expect(a, 'лучник отряда выделен щелчком').not.toBe(0);
    const before = await teamOf(page, a);
    expect(before).toMatchObject({ member: true, caste: ARCHER });
    expect(before.cells.length).toBe(4); // число: по клетке в каждой из 4 сеток
    await clickFrame(page, PROMOTE_AT.x + (w - 800), PROMOTE_AT.y); // число: боковая панель — у правого края
    await expect.poll(async () => (await teamOf(page, a)).caste, { timeout: 30_000 }).toBe(COMM1);
    await page.keyboard.press('KeyT');
    await expect.poll(() => leader(page)).toBe(a); // окно открыто на выделенном — новом командире
    await page.screenshot({ path: test.info().outputPath(`t-new-${mode}.png`) });
    for (let k = 0; k < 7 && (await leader(page)) !== HERO; k++) await clickPic(page, ROW.x, ROW.y + ROW.dy * k); // число: рядов в окне
    expect(await leader(page)).toBe(HERO);
    await page.waitForTimeout(300); // число: мс — кадр окна
    await page.screenshot({ path: test.info().outputPath(`t-old-${mode}.png`) }); // глазами: в разметке героя повышенного нет
    const after = await teamOf(page, a);
    expect(after).toEqual({ size: before.size - 1, member: false, caste: COMM1, cells: [] });
    expect(errors).toEqual([]);
  });
}
