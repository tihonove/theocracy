// Лаборатория поздней игры в браузере (этап 28, критерий 4; дымовой): состояния late/* — сохранения эталона «перед событием»
// (work/28-verify-late/scenes/<сцена>/before.tsg, раздаёт дев-сервер; нет — пропуск). Все модули настоящие; сутки адресом
// (t=) доводят до события: брифинг М2 (t=15), окно М8 при входе (cmd=enterProvince), высадка испанцев и осада (кнопка «сутки»
// — время стоит, причина в строке состояния). Адреса — stages/28-verify-late/out/how-to-run.md.
import { expect, test, type Page } from '@playwright/test';

const MODS = 'modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}
async function needScene(page: Page, scene: string): Promise<void> {
  const idx = await (await page.request.get('/lab-work/index.json')).json() as Record<string, string>;
  test.skip(idx[`28-verify-late/scenes/${scene}/before.tsg`] !== 'ok', `нет сохранения эталона ${scene} в work/ (late_oracle.py)`);
}

test('late/m2: таблицы обработчика; t=15 — брифинг М2 (mission02_info) в виде mission-info', async ({ page }) => {
  await needScene(page, 'm2');
  const errors = watchErrors(page);
  await page.goto(`/?view=missions&state=late/m2&${MODS}`);
  await expect(page.locator('#missions-list')).toContainText('mission_name_02', { timeout: 90_000 });
  await page.goto(`/?view=mission-info&state=late/m2&${MODS}&t=15`); // число: ≈ 6 суток по 200 мс
  await expect(page.locator('#frame-status')).toContainText('mission02_info', { timeout: 90_000 });
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'mission-info');
  expect(errors).toEqual([]);
});

test('late/m8: вход в 11 командой адреса — окно М8 (mission08_text_s0)', async ({ page }) => {
  await needScene(page, 'm8');
  const errors = watchErrors(page);
  await page.goto(`/?view=mission-info&state=late/m8&${MODS}&cmd=enterProvince:province=11&t=1`);
  await expect(page.locator('#frame-status')).toContainText('mission08_text_s0', { timeout: 90_000 });
  expect(errors).toEqual([]);
});

test('late/spain-closed: t=10 — высадка испанцев в 25; «сутки» — время стоит (осада)', async ({ page }) => {
  await needScene(page, 'spain-closed');
  const errors = watchErrors(page);
  await page.goto(`/?view=missions&state=late/spain-closed&${MODS}&t=10`); // число: высадка на 7-м такте
  await expect(page.locator('#spain-landed')).toHaveText('1', { timeout: 90_000 });
  await page.goto(`/?view=table&state=late/spain-closed&${MODS}&t=10`);
  await expect(page.locator('#date')).toHaveText('1519/04/09', { timeout: 90_000 }); // день высадки 1 (эталон ✅)
  const date = await page.locator('#date').textContent();
  await page.locator('#step-day').click();
  await expect(page.locator('#status')).toContainText('осада', { timeout: 60_000 });
  await expect(page.locator('#date')).toHaveText(date!);
  expect(errors).toEqual([]);
});
