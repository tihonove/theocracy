// От этапа 17 (сквозная партия, этап 13): /play.html со всеми модулями игры — вход отрядом в провинцию ИИ → бой.
// Prophecy → Ok (провинция 25) → Escape → Realm. Отряд игрока: в новой партии его нет, а выход людей из провинции в Realm
// (постройка-выход) интерфейсом порта не сделан — подготовка одной командой ядра `march` (та же, что у ИИ и автопрогона):
// 24 бойца провинции 25 → отряд у города 25 с приказом «идти в 25 и ждать». Дальше — мышью, как игрок: клик по городу 25 —
// отряд выделен; правый клик по 31 (Axocopan) — Caravan Command Panel; кнопка «войти с боем» (unitEnter); Backspace — время
// пошло, m — скорость 100; отряд приходит к 31 — люди в точке входа (война объявлена приходом); правый клик по 31 — вход:
// ИИ ставит армию людьми, боевой ИИ ведёт её на людей игрока — удары (manHit) в журнале партии. Без ошибок консоли.
import { expect, test, type Page } from '@playwright/test';

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600);
  await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
const TOWN25 = { x: 421, y: 358 }, TOWN31 = { x: 389, y: 379 }; // число: города на экране Realm (tests/e2e/trade-realm.spec.ts)
const CMD_ENTER = { x: 0xb4 + 0xc0 + 22, y: 0x78 + 0x1b + 20 }; // число: Caravan Command Panel (0xb4, 0x78), кнопка 4 (0xc0, 0x1b)
type G = { game: { runner: { send(c: unknown): void }; state: { save: { game: { realm: { realmUnits: { items: { fields: number[]; cmds: { items: { cls: string }[] } }[] };
  provinces: { items: { owner: number; enterPositions: { men: { groups: unknown[]; singles: { tribe: number }[] } }[]; men: ({ singles: { index: number; caste: number; cur: number[] }[] } | null)[] }[] } } } }; screen: { kind: string } } }; log: { type: string }[] };

test('вход отрядом в провинцию ИИ → бой (все модули игры)', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  expect(await page.evaluate(() => (window as never as { __theo: { modules(): unknown } }).__theo.modules())).toBeNull();
  await clickAt(page, 60, 261); // Prophecy
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 30_000 });
  expect(await page.evaluate(() => (window as never as { __theo: { modules(): Record<string, string> } }).__theo.modules()))
    .toMatchObject({ economy: 'original', combat: 'original', magic: 'original', realm: 'original', ai: 'original', missions: 'original' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm');

  // подготовка: march 24 бойцов 25 → 25 (отряд у города 25, GoTown + Wait) — команда ядра
  const unit = await page.evaluate(() => {
    const t = (window as never as { theo: G }).theo, g = t.game.state.save.game;
    const men = g.realm.provinces.items[25].men[0]!.singles.filter(m => [26, 6, 1].includes(m.caste) && m.cur[0] > 0).slice(0, 24).map(m => m.index);
    t.game.runner.send({ type: 'march', tribe: 0, from: 25, to: 25, count: men.length, men });
    return g.realm.realmUnits.items.length; // номер нового отряда (такт исполнит команду)
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(i => (window as never as { theo: G }).theo.game.state.save.game.realm.realmUnits.items[i]?.fields[4], unit)).toBe(0);

  await clickAt(page, TOWN25.x, TOWN25.y); // выделить отряд
  await clickAt(page, TOWN31.x, TOWN31.y, 'right'); // приказ: Caravan Command Panel
  const rp = await page.evaluate(() => (window as never as { __theo: { shell(): { realmPanels?: { unitCmd?: { unit: number; province: number; enabled: Record<string, boolean> } | null } } } }).__theo.shell().realmPanels?.unitCmd ?? null);
  expect(rp).toMatchObject({ unit, province: 31, enabled: { enter: true } });
  await clickAt(page, CMD_ENTER.x, CMD_ENTER.y); // «войти с боем»
  await page.waitForTimeout(300);
  expect(await page.evaluate(i => (window as never as { theo: G }).theo.game.state.save.game.realm.realmUnits.items[i].cmds.items.map(c => c.cls), unit)).toContain('cUCMDEnter');

  await page.keyboard.press('m'); // скорость 100 и пуск
  // отряд пришёл: люди игрока в точке входа 31
  await expect.poll(() => page.evaluate(() => (window as never as { theo: G }).theo.game.state.save.game.realm.provinces.items[31]
    .enterPositions.some(e => e.men.singles.some(m => m.tribe === 0) || e.men.groups.length > 0)), { timeout: 120_000 }).toBe(true);
  await page.keyboard.press('Backspace'); await page.waitForTimeout(300); // пауза
  await clickAt(page, TOWN31.x, TOWN31.y, 'right'); // вход
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await expect(page.locator('#state')).toContainText('провинция 31');
  await expect.poll(() => page.evaluate(() => (window as never as { theo: G }).theo.log.some(e => e.type === 'manHit')), { timeout: 180_000 }).toBe(true);
  expect(errors).toEqual([]); // этап 54: фильтр ERR_INSUFFICIENT_RESOURCES снят — после правки Resources.load (кр. 7) отказов нет
});
