// Дымовой прогон окон Realm на /play.html (критерий 12 этапа 14, кусок Б): Prophecy → Ok → провинция 25 → Escape → Realm;
// каждое окно открывается и закрывается как в оригинале — Settings (o, кнопка 3.raw; OK), Storage Limit (p → своя провинция;
// Ok), Info (i → своя провинция → Province Info; Escape; Limit поверх), Diplomacy (d, кнопка 1.raw; Close, d), торговля
// (Transportation Panel: своего отряда в новой партии нет — тест кладёт в партию отряд игрока, как состояние каталога
// built/realm-caravan, затем два левых клика по нему; Exit).
// Состояние — отладочный крючок window.__theo.shell() (только чтение); кадр меняется при открытии окна.
import { expect, test, type Page } from '@playwright/test';

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { px: b.x + (x + 0.5) * b.width / 800, py: b.y + (y + 0.5) * b.height / 600 };
}
async function clickAt(page: Page, x: number, y: number) {
  const { px, py } = await at(page, x, y);
  await page.mouse.move(px, py);
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.waitForTimeout(200);
}
async function key(page: Page, k: string) { await page.keyboard.press(k); await page.waitForTimeout(200); }
type Rp = { mode: number; settings: unknown; diplomacy: unknown; info: number | null; storage: { province: number } | null; sel?: number[]; trade?: { unit: number } | null };
type Shell = { screen: string; realmPanels?: Rp };
const shell = (page: Page) => page.evaluate(() => (window as never as { __theo: { shell(): Shell } }).__theo.shell());
const rp = async (page: Page) => (await shell(page)).realmPanels ?? { mode: 0, settings: null, diplomacy: null, info: null, storage: null };
async function canvasHash(page: Page): Promise<number> {
  return page.locator('#screen').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, 800, 600).data;
    let h = 0x811c9dc5;
    for (let i = 0; i < d.length; i += 4) h = Math.imul(h ^ d[i] ^ (d[i + 1] << 8) ^ (d[i + 2] << 16), 0x01000193) >>> 0;
    return h;
  });
}
const OWN = { x: 421, y: 352 }; // Halls of Freedom (сценарий play этапа 0)

test('окна Realm открываются и закрываются', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 30_000 });
  await key(page, 'Escape');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm');
  const park = await at(page, 760, 300);
  await page.mouse.move(park.px, park.py);
  await page.waitForTimeout(200);
  const h0 = await canvasHash(page);

  // Settings: o — открыть, o — закрыть; кнопка 3.raw — открыть, OK — закрыть
  await key(page, 'o');
  expect((await rp(page)).settings).not.toBeNull();
  expect(await canvasHash(page)).not.toBe(h0);
  await key(page, 'o');
  expect((await rp(page)).settings).toBeNull();
  await clickAt(page, 145, 13);
  expect((await rp(page)).settings).not.toBeNull();
  await clickAt(page, 395, 481);
  expect((await rp(page)).settings).toBeNull();

  // Storage Limit: p — режим выбора, клик по своей провинции — окно, Ok — закрыть
  await key(page, 'p');
  expect((await rp(page)).mode).toBe(1);
  await clickAt(page, OWN.x, OWN.y);
  expect((await rp(page)).storage?.province).toBe(25);
  await clickAt(page, 408, 462);
  expect((await rp(page)).storage).toBeNull();

  // Info: кнопка 5.raw — режим, клик по своей — Province Info; Limit — Storage поверх, Ok; Escape — закрыть
  await clickAt(page, 185, 13);
  expect((await rp(page)).mode).toBe(2);
  await clickAt(page, OWN.x, OWN.y);
  expect((await rp(page)).info).toBe(25);
  await clickAt(page, 520, 14);
  expect((await rp(page)).storage?.province).toBe(25);
  await clickAt(page, 408, 462);
  expect((await rp(page)).storage).toBeNull();
  await key(page, 'Escape');
  expect((await rp(page)).info).toBeNull();
  expect((await shell(page)).screen).toBe('realm');

  // Diplomacy: d — открыть, Close — закрыть; кнопка 1.raw — открыть, d — закрыть
  await key(page, 'd');
  expect((await rp(page)).diplomacy).not.toBeNull();
  await clickAt(page, 398, 462);
  expect((await rp(page)).diplomacy).toBeNull();
  await clickAt(page, 237, 13);
  expect((await rp(page)).diplomacy).not.toBeNull();
  await key(page, 'd');
  expect((await rp(page)).diplomacy).toBeNull();

  // Transportation Panel: свой отряд (как built/realm-caravan: поля отряда oracle/s3-built, племя 0, у города провинции 25)
  const u = await page.evaluate(() => {
    type Unit = { fields: number[] } & Record<string, unknown>;
    const g = (window as never as { theo: { game: { state: { save: { game: { realm: {
      provinces: { items: { town: number }[] }; crosses: { items: { fields: number[] }[] }; realmUnits: { items: Unit[] } } } } } } } }).theo.game.state.save.game.realm;
    const c = g.crosses.items[g.provinces.items[25].town]?.fields ?? [0, 0];
    const fields = [26, 0, 0, 0, 0, 1, 4, 0, 78, 0, c[0] + 30, c[1], 1, 0];
    g.realmUnits.items.push({ cmds: { step: 3, items: [] }, currentCmd: 0, unkA4: new Array(0x1c).fill(0), unkC4: 0, province: 0,
      men: { groups: [], singles: [] }, id: 0, fields, unk28: [0, 0, 0, 0, 0, 0], unk2e: [0, 0, 0, 0, 0, 0], tail: [0, 0, 0, 0, 0] });
    return { x: fields[10], y: fields[11] + 30 - 10, i: g.realmUnits.items.length - 1 }; // точка отряда + начало карты (ff.raw 30), на фигурке
  });
  await clickAt(page, u.x, u.y);
  expect((await rp(page)).sel).toEqual([u.i]); // этап 16: выделенные отряды — набор (режим 3)
  await clickAt(page, u.x, u.y);
  expect((await rp(page)).trade?.unit).toBe(u.i);
  await clickAt(page, 72 + 300 + 27, 46 + 0x1dd + 12); // Exit (TRADE_AT (72, 46) + cVOAButton (0x12c, 0x1dd))
  expect((await rp(page)).trade ?? null).toBeNull();
  expect((await shell(page)).screen).toBe('realm');
  expect(errors).toEqual([]);
});

test('лаборатория: виды окон Realm открываются', async ({ page }) => {
  for (const [v, st] of [['realm-settings', 'init'], ['realm-storage', 'init'], ['realm-diplomacy', 'built/realm-relations'], ['realm-info', 'init'],
    ['realm-trade', 'built/realm-caravan']]) {
    await page.goto(`/?view=${v}&state=${st}`);
    await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', v, { timeout: 30_000 });
  }
});
