// Лагерь (этап 20, Р-1 этапа 13): /play.html — Prophecy → провинция 25 → L → щелчок (250, 450) — палатка → рамка вокруг войска
// (160, 180)–(300, 365) → правый клик по палатке (240, 440) — воины входят → Escape → в Realm отряд игрока из них.
// Точки — как у эталона (stages/13-playthrough/src/play_oracle.py: CAMP_AT, WARRIORS_RECT, CAMP_CLICK; c0 — 24 воина).
import { expect, test, type Page } from '@playwright/test';

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
async function dragAt(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const a = await pt(page, x0, y0), b = await pt(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
const screen = (page: Page) => page.locator('#state');
type B = { type: number; index: number; menInside: number };
type Theo = { theo: { shell: { prov: { selectedMen: number[]; panels?: { placing: number | null } } | null }; game: { state: { save: { game: { realm: {
  provinces: { items: { buildings: B[] }[] }; realmUnits: { items: { men: { groups: { members: unknown[] }[]; singles: unknown[] } }[] } } } } } } } };
const TENT = 52; // число: тип Tent (cBld_Tent::vslot3 = 0x34)
const tents = (page: Page) => page.evaluate(t => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[25].buildings.filter(b => b.type === t), TENT);

test('play.html: лагерь — L, щелчок, рамка, правый клик по лагерю, Escape → отряд Realm', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as Theo).theo.shell.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  await page.mouse.move((await pt(page, 250, 450)).x, (await pt(page, 250, 450)).y);
  await page.keyboard.press('l');
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.panels?.placing)).toBe(TENT);
  await clickAt(page, 250, 450); // число: CAMP_AT
  await expect.poll(async () => (await tents(page)).length).toBe(1);
  await dragAt(page, 160, 180, 300, 365); // число: WARRIORS_RECT
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.selectedMen.length)).toBe(24); // число: 24 воина (c0)
  await page.waitForTimeout(500); // картинка палатки (попадание правого клика — по её пикселям)
  await clickAt(page, 240, 440, 'right'); // число: CAMP_CLICK
  await expect.poll(async () => (await tents(page))[0]?.menInside ?? 0, { timeout: 60_000 }).toBe(24); // число: inCamp эталона c0
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  const n = await page.evaluate(() => (window as never as Theo).theo.game.state.save.game.realm.realmUnits.items.map(u =>
    u.men.groups.reduce((k, g) => k + 1 + g.members.length, u.men.singles.length)));
  expect(n).toEqual([24]); // число: отряд игрока 24 человека (c0.tsg)
  expect(await tents(page)).toEqual([]);
  expect(errors).toEqual([]);
});
