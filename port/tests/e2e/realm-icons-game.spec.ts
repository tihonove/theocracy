// Этап 34, замечание человека 6: значок отряда на карте Realm — по составу (FUN_0812bfd0 / FUN_0812bf60 / FUN_0812cc80).
// /play.html только мышью и клавишами: Prophecy → 25 → лагерь из 24 воинов (как camp-game / landing-game) → Escape → Realm:
// у своего отряда поверх фигурки — значок воинов nepesegh.raw (корона), каждый его пиксель — в кадре; щелчок по отряду —
// под фигуркой data/8/select.raw (выделение, +0x4d). Снимки — realm-unit.png, realm-unit-selected.png.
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
const W = 'window';
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const TENT = 52; // число: тип Tent (cBld_Tent::vslot3 = 0x34)
const PARK = { x: 760, y: 300 }; // число: курсор в сторону от карты (REALM_PARK)

/** Сколько непрозрачных пикселей картинки `img` (в точке отряда − сдвиг) лежат в кадре порта как есть: [совпало, всего]. */
const imgInFrame = (page: Page, img: string, dx: number, dy: number) => ev<[number, number]>(page, `(() => {
  const t = (${W}).theo, u = t.game.state.save.game.realm.realmUnits.items[0], im = t.res.image(${JSON.stringify(img)});
  const top = t.res.image('data/realm/ff.raw').height; // верх карты Realm (mapOrigin = высота REALM_TOPBAR)
  const ox = u.fields[10] - ${dx}, oy = u.fields[11] + top - ${dy};
  let ok = 0, all = 0;
  for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
    const k = im.pixels[y * im.width + x]; if (!k) continue;
    all++; if (t.frame.px[(oy + y) * 800 + ox + x] === im.pal[k]) ok++;
  }
  return [ok, all]; })()`);

test('play.html: отряд воинов на Realm — значок воинов поверх фигурки; щелчок — выделение', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await page.waitForFunction(`!!(${W}).theo.shell.prov`, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  await page.mouse.move((await pt(page, 250, 450)).x, (await pt(page, 250, 450)).y);
  await page.keyboard.press('l');
  await clickAt(page, 250, 450); // число: CAMP_AT (camp-game.spec.ts)
  await dragAt(page, 160, 180, 300, 365); // число: WARRIORS_RECT
  await expect.poll(() => ev(page, `(${W}).theo.shell.prov.selectedMen.length`)).toBe(24); // число: 24 воина (c0)
  await page.waitForTimeout(500);
  await clickAt(page, 240, 440, 'right'); // число: CAMP_CLICK
  await expect.poll(() => ev(page, `(${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.type === ${TENT})?.menInside ?? 0`), { timeout: 60_000 }).toBe(24);
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await page.mouse.move((await pt(page, PARK.x, PARK.y)).x, (await pt(page, PARK.x, PARK.y)).y);
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('realm-unit.png') });
  // отряд из 24 воинов: у оригинала — значок воинов (nepesegh.raw, флаг +0xcd), в точке отряда − (9, 0x11)
  const [ok, all] = await imgInFrame(page, 'data/realm/caravanbabu/nepesegh.raw', 9, 0x11); // число: UNIT_HOTSPOT
  expect(await ev(page, `(${W}).theo.realmView().units[0].marks`)).toEqual([1]); // число: UNIT_MARKS[1] — воины
  expect(all).toBeGreaterThan(0);
  expect(ok).toBe(all); // значок рисуется последним — все его пиксели в кадре
  // щелчок по отряду — выделение: select.raw под фигуркой (видна часть — фигурка и значок поверх)
  const u = await ev<number[]>(page, `(${W}).theo.game.state.save.game.realm.realmUnits.items[0].fields`);
  const sel0 = await imgInFrame(page, 'data/8/select.raw', 0xd, 0x19); // число: UNIT_SELECT
  await clickAt(page, u[10], u[11] + 23 - 3); // число: верх карты Realm, чуть выше точки отряда
  await expect.poll(() => ev(page, `(${W}).theo.shell.realmPanels?.sel`)).toEqual([0]);
  await page.mouse.move((await pt(page, PARK.x, PARK.y)).x, (await pt(page, PARK.x, PARK.y)).y);
  await page.waitForTimeout(500);
  const sel1 = await imgInFrame(page, 'data/8/select.raw', 0xd, 0x19); // число: UNIT_SELECT
  await page.screenshot({ path: test.info().outputPath('realm-unit-selected.png') });
  expect(sel1[0]).toBeGreaterThan(sel0[0] + sel1[1] / 2); // больше половины выделения видно только после щелчка
  expect((await imgInFrame(page, 'data/realm/caravanbabu/nepesegh.raw', 9, 0x11))[0]).toBe(all); // число: UNIT_HOTSPOT
  expect(errors).toEqual([]);
});
