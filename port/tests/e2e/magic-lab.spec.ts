// Лаборатория магии в браузере (этап 9, кусок Д): вид magic — жрец, кнопка заклинания → правая кнопка по клетке → cast (в
// адресе cmd=), заклинание живёт, мана списана; на заглушках — ссылка на настоящие бой и магию; вид magic-pyramid —
// Sacrifice с кадра/кнопки, сутки Realm — мана растёт; каждое состояние этапа открывается в своём виде.
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const REAL = 'modules=combat=original,magic=original&cmd=enterProvince:province=25';

test('magic: кнопка заклинания, правая по клетке — cast; заклинание и мана', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=magic&state=built/magic-sun&${REAL}&t=1`);
  await expect(page.locator('#mg-mana')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#mg-frame #frame-status')).toContainText('выделено', { timeout: 60_000 });
  await expect(page.locator('#mg-stub')).toHaveCount(0);
  await page.locator('[data-spell="0"]').click();
  await expect(page.locator('#mg-selected')).toContainText('Sacred Fire');
  await page.locator('[data-spell="2"]').click(); // Daemon Ball — в клетку
  await expect(page.locator('#mg-selected')).toContainText('Daemon Ball');
  // правая кнопка по земле: камера на жреце (середина окна карты 640×546 с 30-й строки), на 3 клетки правее
  await page.locator('#mg-frame canvas#frame').scrollIntoViewIfNeeded(); // кнопки справа прокрутили страницу
  const c = (await page.locator('#mg-frame canvas#frame').boundingBox())!;
  await page.mouse.click(c.x + 320 + 96, c.y + 30 + 273, { button: 'right' }); // число: 3 клетки по 32 пикс.
  // этап 40, кусок Г: FUN_081e0510 — обычный приказ («идти», 0x12) и за ним заклинание (0x22) ✅ эталон e40-farspell
  await expect(page.locator('#mg-action-status')).toHaveText('manMove, cast: исполнено', { timeout: 30_000 });
  expect(await page.locator('#address').getAttribute('href')).toContain('@cast:tribe=0,province=25');
  await page.locator('#speed').selectOption('12');
  await page.locator('#play').click();
  await expect(page.locator('#mg-events')).toContainText('spellCast', { timeout: 60_000 });
  await page.locator('#play').click();
  expect(Number(await page.locator('#mg-mana td[data-k="mana-0"]').textContent())).toBeLessThan(2000); // число: мана состояния
  expect(errors).toEqual([]);
});

test('magic на заглушках: открывается, ссылка на бой и магию', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=magic&state=built/magic-high-sun');
  await expect(page.locator('#mg-stub')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#mg-frame #frame-status')).toContainText('выделено', { timeout: 60_000 });
  await page.locator('#mg-real').click();
  await expect(page.locator('#mg-combat')).toHaveText('original', { timeout: 60_000 });
  await expect(page.locator('#mg-spellbar button')).toHaveCount(6); // число: верховный — 6 кнопок
  expect(errors).toEqual([]);
});

test('magic-pyramid: Sacrifice, сутки — мана растёт', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=magic-pyramid&state=built/magic-sacrifice&modules=magic=original');
  await expect(page.locator('#py-pyramids')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#py-frame #frame-status')).toContainText('пирамида', { timeout: 60_000 });
  await page.locator('[data-act="sacrifice"]').click();
  await expect(page.locator('#py-action-status')).toHaveText('sacrifice: исполнено');
  await expect(page.locator('#py-pyramids td[data-k="sacrificing"]')).toHaveText('да');
  await page.locator('#step-day').click();
  await page.locator('#step-day').click();
  await expect(page.locator('#mg-mana td[data-k="mana-0"]')).not.toHaveText('0', { timeout: 30_000 });
  expect(errors).toEqual([]);
});

const STATES = ['magic-sun', 'magic-moon', 'magic-stars', 'magic-nature', 'magic-soul', 'magic-high-sun', 'magic-no-mana', 'magic-area', 'magic-group',
  'magic-summon', 'magic-convert', 'magic-teleport', 'magic-ring-of-love'];
const PYRAMIDS = ['magic-pyramid-small', 'magic-pyramid-high', 'magic-sacrifice', 'magic-ceremony'];

test('каждое состояние этапа открывается в своём виде', async ({ page }) => {
  test.setTimeout(600_000); // число: мс — 17 состояний
  const errors = watchErrors(page);
  for (const id of STATES) {
    await page.goto(`/?view=magic&state=built/${id}&${REAL}&t=1`);
    await expect(page.locator('#mg-frame #frame-status')).toContainText('выделено', { timeout: 60_000 });
    await expect(page.locator('#mg-spellbar button').first()).toBeVisible();
  }
  for (const id of PYRAMIDS) {
    await page.goto(`/?view=magic-pyramid&state=built/${id}&modules=magic=original`);
    await expect(page.locator('#py-frame #frame-status')).toContainText('пирамида', { timeout: 60_000 });
    await expect(page.locator('#py-pyramids tr.sel')).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});
