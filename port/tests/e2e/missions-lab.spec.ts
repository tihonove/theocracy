// Этап 12, кусок Г: дымовой прогон видов лаборатории окон миссий — каждый вид открывается на состоянии этапа (missions=original,
// остальное — заглушки), кадр на canvas; шаг «сутки» — окно брифинга из журнала сессии; таблицы обработчика.
import { expect, test } from '@playwright/test';

const MOD = 'modules=missions=original';
const VIEWS = ['mission-info', 'mission-outcome', 'mission-objectives', 'mission-landing', 'mission-gameend'];

test('виды окон миссий открываются (кадр на canvas, без ошибок)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  for (const v of VIEWS) {
    await page.goto(`/?view=${v}&state=built/missions-day1&${MOD}`);
    await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', v, { timeout: 60_000 });
  }
  expect(errors).toEqual([]);
});

test('вид missions: таблицы обработчика; сутки → брифинг М1 в виде mission-info', async ({ page }) => {
  await page.goto(`/?view=missions&state=built/mw-m1-eve&${MOD}`);
  await expect(page.locator('#missions-list')).toContainText('mission_name_01', { timeout: 60_000 });
  await expect(page.locator('#missions-timers')).toContainText('Spain0');
  await page.goto(`/?view=mission-info&state=built/mw-m1-eve&${MOD}&t=14`);
  await expect(page.locator('#frame-status')).toContainText('mission01_info', { timeout: 60_000 });
});

test('высадка испанцев: сутки после spain-first-eve — испанский отряд в таблице, кадр Realm', async ({ page }) => {
  await page.goto(`/?view=missions&state=built/spain-first-eve&${MOD}&t=14`);
  await expect(page.locator('#spain-landed')).toHaveText('1', { timeout: 60_000 });
  await page.goto(`/?view=mission-landing&state=built/spain-first-eve&${MOD}&t=14`);
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'mission-landing', { timeout: 60_000 });
});
