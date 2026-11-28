// Этап 34, замечания человека 3 и 7 — вводом на /play.html (мышь и клавиши, как играет человек); снимки — в отчёт теста.
//   строка 3: Prophecy → провинция 25 → щелчок по дворцу → Governor: наместник сразу вне дворца, на месте выхода (✅ b34-gov);
//   строка 7: L, щелчок — лагерь; рамка вокруг войска; правый клик по лагерю и СРАЗУ Escape: в отряде Realm все 24 (✅ b34-camp).
// Точки — как у эталона (stages/34-feedback-4/src/oracle/gov.txt, camp.txt; camp-game.spec.ts, economy-panels-game.spec.ts).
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
type M = { index: number; casteField: number; building: number; x: number; y: number; voidPosReason: number };
type B = { type: number; index: number; menInside: number; workers: number[] };
type Theo = { theo: { shell: { prov: { selectedMen: number[]; selectedBuilding: number | null; slide?: unknown; panels?: { placing: number | null; side: { child: string } } } | null };
  game: { state: { save: { game: { tribes: { jewel: number }[]; realm: { provinces: { items: { buildings: B[]; men: { singles: M[] }[] }[] };
    realmUnits: { items: { men: { groups: { members: unknown[] }[]; singles: unknown[] } }[] } } } } } } } };
const W = (page: Page) => page;
const PALACE_TYPE = 0x26, TENT = 52, GOVERNOR = 7; // число: Bossbld, Tent (BUILDING_TYPES), каста cMan_Governor
const PALACE_AT = { x: 320, y: 282 }; // число: дворец новой партии на экране
const GOVERNOR_BUY = { x: 640 + 0x12 + 50, y: 30 + 0x1ab + 10 }; // число: кнопка Governor (palace.ts (0x12, 0x1ab))

async function newGame(page: Page) {
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as Theo).theo.shell.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
}
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

test('строка 3: дворец → Governor — наместник выходит из дворца (на месте выхода, виден на карте)', async ({ page }, info) => {
  const errors = errorsOf(page);
  await newGame(page);
  const palace = await page.evaluate(t => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.type === t)!.index, PALACE_TYPE);
  for (const [dx, dy] of [[0, 0], [12, -8], [-12, -8], [0, -16]]) { // число: точки на картинке дворца
    await clickAt(page, PALACE_AT.x + dx, PALACE_AT.y + dy);
    if (await page.evaluate(() => (window as never as Theo).theo.shell.prov!.selectedBuilding) === palace) break;
  }
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.panels?.side.child)).toBe('bld');
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.slide ?? null)).toBeNull();
  const jewel0 = await page.evaluate(() => (window as never as Theo).theo.game.state.save.game.tribes[0].jewel);
  await clickAt(page, GOVERNOR_BUY.x, GOVERNOR_BUY.y);
  const gov = () => W(page).evaluate(c => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[25].men[0].singles.filter(m => m.casteField === c), GOVERNOR);
  await expect.poll(async () => (await gov()).length).toBe(1);
  expect(await page.evaluate(() => (window as never as Theo).theo.game.state.save.game.tribes[0].jewel)).toBe(jewel0 - 150); // число: EGY_DB_GOVERNOR_ARA
  const g = (await gov())[0];
  expect(g).toMatchObject({ building: 0, voidPosReason: 3 }); // число: +0xfc = 3 — стоит на карте (до правки: в дворце, x = 0xffff)
  expect(g.x).toBeLessThan(0xffff); // число: «нет места»
  const inside = await page.evaluate(i => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.index === i)!.workers, palace);
  expect(inside).not.toContain(g.index);
  await page.waitForTimeout(500);
  await info.attach('governor-out', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('строка 7: лагерь, рамка, правый клик по лагерю и сразу Escape — в отряде Realm все 24', async ({ page }, info) => {
  const errors = errorsOf(page);
  await newGame(page);
  await page.mouse.move((await pt(page, 250, 450)).x, (await pt(page, 250, 450)).y);
  await page.keyboard.press('l');
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.panels?.placing)).toBe(TENT);
  await clickAt(page, 250, 450); // число: CAMP_AT
  const tents = () => page.evaluate(t => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[25].buildings.filter(b => b.type === t), TENT);
  await expect.poll(async () => (await tents()).length).toBe(1);
  await dragAt(page, 160, 180, 300, 365); // число: WARRIORS_RECT
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.selectedMen.length)).toBe(24); // число: 24 воина
  await page.waitForTimeout(500); // картинка палатки (попадание правого клика — по её пикселям)
  await clickAt(page, 240, 440, 'right'); // число: CAMP_CLICK
  await page.waitForTimeout(300); // число: мс — как у эталона b34-camp (0,4 с), никто не дошёл
  const inTent = (await tents())[0].menInside;
  expect(inTent).toBeLessThan(24); // число: не все вошли
  await info.attach('camp-going', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  const n = await page.evaluate(() => (window as never as Theo).theo.game.state.save.game.realm.realmUnits.items.map(u =>
    u.men.groups.reduce((k, g) => k + 1 + g.members.length, u.men.singles.length)));
  expect(n).toEqual([24]); // число: до правки — только успевшие войти (inTent)
  expect(await tents()).toEqual([]);
  await page.waitForTimeout(500);
  await info.attach('realm-unit', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
