// Этап 40, кусок Б (критерии 11, 15) — вводом на /play.html: подсветка провинции под курсором и строка полосы Realm и окон.
// Разбор — stages/40-shell-tails-3/out/part-b-realm.md; node-двойники — tests/tails3-realm-help.test.ts, tails3-realm-oracle.test.ts.
// Prophecy → провинция 25 → лагерь из 24 воинов (как camp-game, c0 эталона) → Escape → Realm:
//   1) курсор над провинцией 32 — она подсвечена (пиксель холста светлее), в полосе «Mirror of Kauni»; кнопка выхода —
//      «Exit from game»; вне карты подсветка гаснет;
//   2) щелчок по отряду, ещё щелчок — Transportation Panel: дни еды лам — строка NVL_help, Exit окна — Trade_Exit;
//   3) окно закрыто, отряд выделен, правый щелчок по 32 — Caravan Command Panel: кнопка Attack — «Attack», 32 подсвечена под окном.
import { expect, test, type Page } from '@playwright/test';

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; // число: экран игры 800×600
};
async function moveTo(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); await page.waitForTimeout(250); }
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  await moveTo(page, x, y);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(300);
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
type Theo = { theo: { shell: { prov: { selectedMen: number[]; panels?: { placing: number | null } } | null; realmPanels?: { trade?: unknown; unitCmd?: unknown } };
  realmBar: { help?: string | null }; realmHover: { last: number | null; lit: boolean }; res: { str(k: string): string };
  game: { state: { save: { game: { realm: { provinces: { items: { buildings: { type: number; menInside: number }[] }[] }; realmUnits: { items: unknown[] } } } } } } } };
const theo = <T>(page: Page, f: (t: Theo['theo']) => T): Promise<T> =>
  page.evaluate(src => (0, eval)(`(${src})`)((window as never as Theo).theo), f.toString()) as Promise<T>;
const bar = (page: Page) => page.evaluate(() => (window as never as Theo).theo.realmBar.help ?? null);
const str = (page: Page, k: string) => page.evaluate(k2 => (window as never as Theo).theo.res.str(k2), k);
const lit = (page: Page) => page.evaluate(() => { const h = (window as never as Theo).theo.realmHover; return h.lit ? h.last : null; });
/** Пиксель холста (в точке экрана игры) — RGBA. */
const pixel = (page: Page, x: number, y: number) => page.evaluate(([px, py]) => {
  const c = document.querySelector('#screen') as HTMLCanvasElement, g = c.getContext('2d')!;
  return [...g.getImageData(Math.floor(px * c.width / 800), Math.floor(py * c.height / 600), 1, 1).data]; // число: экран 800×600
}, [x, y]);
const TENT = 52; // число: тип Tent (cBld_Tent::vslot3 = 0x34)
const P32 = { x: 455, y: 385 }; // число: точка провинции 32 (Mirror of Kauni)

test('play.html: Realm — подсветка под курсором, строки полосы карты, кнопок, окна торговли и окна команды', async ({ page }) => {
  test.setTimeout(240_000);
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
  // лагерь из 24 воинов (как camp-game) → Realm: отряд в городе 25
  await moveTo(page, 250, 450);
  await page.keyboard.press('l');
  await expect.poll(() => theo(page, t => t.shell.prov!.panels?.placing)).toBe(TENT);
  await clickAt(page, 250, 450); // число: CAMP_AT
  await dragAt(page, 160, 180, 300, 365); // число: WARRIORS_RECT
  await expect.poll(() => theo(page, t => t.shell.prov!.selectedMen.length)).toBe(24); // число: 24 воина
  await page.waitForTimeout(500);
  await clickAt(page, 240, 440, 'right'); // число: CAMP_CLICK
  await expect.poll(() => theo(page, t => t.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.type === 52)?.menInside ?? 0), { timeout: 60_000 }).toBe(24);
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await page.waitForTimeout(800);

  // 1) подсветка и строка карты
  await moveTo(page, 600, 120); await page.waitForTimeout(300);
  const before = await pixel(page, 470, 400);
  await moveTo(page, P32.x, P32.y);
  await expect.poll(() => lit(page)).toBe(32);
  await expect.poll(() => bar(page)).toBe(await str(page, 'provincename_32'));
  const after = await pixel(page, 470, 400);
  expect(after.slice(0, 3)).not.toEqual(before.slice(0, 3)); // сложение цвета провинции — светлее
  await moveTo(page, 0x53 + 8, 12); // кнопка выхода (вне карты — подсветка гаснет)
  await expect.poll(() => bar(page)).toBe(await str(page, 'HTLE_ExitGame'));
  await expect.poll(() => lit(page)).toBeNull();
  await moveTo(page, 0x2b2 + 10, 12); // кувшин Луны
  await expect.poll(() => bar(page)).toMatch(/Moon/);

  // 2) окно торговли: щелчок по отряду — выделен, ещё щелчок — окно
  await clickAt(page, 421, 355);
  await clickAt(page, 421, 355);
  await expect.poll(() => theo(page, t => !!t.shell.realmPanels?.trade)).toBe(true);
  await moveTo(page, 72 + 0x73 + 20, 45 + 0x9c + 10); // c1NumberVO лам (NVL_help)
  await expect.poll(() => bar(page)).toBe(await str(page, 'NVL_help'));
  await moveTo(page, 72 + 300 + 20, 45 + 0x1dd + 8); // Exit окна
  await expect.poll(() => bar(page)).toBe(await str(page, 'Trade_Exit'));
  await clickAt(page, 72 + 300 + 20, 45 + 0x1dd + 8);
  await expect.poll(() => theo(page, t => !!t.shell.realmPanels?.trade)).toBe(false);

  // 3) окно команды над провинцией 32 (после окна торговли отряд остаётся выделенным — режим карты 3; иначе — выделить)
  if (!(await theo(page, t => (t.shell.realmPanels as { sel?: number[] } | undefined)?.sel?.length ?? 0))) await clickAt(page, 421, 355);
  await moveTo(page, P32.x, P32.y); await page.waitForTimeout(300);
  await clickAt(page, P32.x, P32.y, 'right');
  await expect.poll(() => theo(page, t => !!t.shell.realmPanels?.unitCmd)).toBe(true);
  await moveTo(page, 403, 171); // кнопка 4 (Attack)
  await expect.poll(() => bar(page)).toBe(await str(page, 'HTLE_Attack'));
  expect(await lit(page)).toBe(32); // окно модально — подсветка застыла
  expect(errors).toEqual([]);
});
