// Страница игры с боем (этап 8, кусок Е): /play.html — Prophecy → провинция 25; щелчок по своему воину — выделен,
// правая кнопка по месту — приказ manMove (в журнале — команда), воин доходит до клетки.
import { expect, test, type Page } from '@playwright/test';

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600;
  await page.mouse.move(px, py); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
const screen = (page: Page) => page.locator('#state');
interface Pick { index: number; x: number; y: number; sx: number; sy: number }

test('play.html: выделил воина, отправил, дошёл', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 30_000 });
  // свой воин в середине окна карты: клетка людей → экран (центр клетки 32×20, окно с (0, 30)) — как view/province/people.ts
  const pick = await page.evaluate(() => {
    const app = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; panel: boolean } }; game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: unknown; members: unknown[] }[]; singles: unknown[] }[] }[] } } } } } } } }).theo;
    const v = app.shell.prov.view, w = app.shell.prov.panel ? 640 : 800;
    type M = { index: number; x: number; y: number; tribe: number; caste: number; building: number; cur: number[] };
    const l = app.game.state.save.game.realm.provinces.items[25].men[0];
    const men = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] as M[];
    const ok = men.filter(m => m.building === 0 && m.cur[0] > 0 && [26, 1, 6].includes(m.caste)).map(m => ({ index: m.index, x: m.x, y: m.y,
      sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, sy: m.y * 10 - v.y + 30 }))
      .filter(p => p.sx > 200 && p.sx < w - 200 && p.sy > 180 && p.sy < 450);
    return ok[0] ?? null;
  }) as Pick | null;
  expect(pick).not.toBeNull();
  await clickAt(page, pick!.sx, pick!.sy - 10);
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { prov: { selectedMen: number[] } } } }).theo.shell.prov.selectedMen)).toEqual([pick!.index]);
  await clickAt(page, pick!.sx - 128, pick!.sy, 'right'); // 4 клетки левее
  const cmd = await page.evaluate(() => (window as never as { theo: { log: { type: string; command?: { type: string; x: number; y: number } }[] } }).theo.log
    .filter(a => a.type === 'command').map(a => a.command!).find(c => c.type === 'manMove') ?? null);
  expect(cmd).not.toBeNull();
  // дошёл: клетка назначения (занята другим — рядом, не дальше клетки) — Chebyshev-расстояние клеток людей ≤ 1
  const where = () => page.evaluate(([i, x, y]) => {
    const app = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: unknown; members: unknown[] }[]; singles: unknown[] }[] }[] } } } } } } } }).theo;
    const l = app.game.state.save.game.realm.provinces.items[25].men[0];
    const m = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].find(q => (q as { index: number }).index === i) as { x: number; y: number };
    return Math.max(Math.abs(m.x - x), Math.abs(m.y - y) >> 1);
  }, [pick!.index, cmd!.x, cmd!.y] as const);
  await expect.poll(where, { timeout: 90_000 }).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
