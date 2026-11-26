// Лаборатория «заклинание против записи эталона» в браузере (этап 27, критерий 4): вид magic-exact на сценах этапа 27 —
// дев-сервер раздаёт start.tsg и покадровый срез из work/27-verify-magic/lab/ (port/states/battles/magic-*.json); шаг — кадр,
// статус кадра (вид battle-exact этапа 26) и заклинаний ufoList «совпадают», кадр на canvas. Записи нет в work/ — пропуск.
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const MODS = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const url = (scene: string, t: number) => `/?view=magic-exact&state=magic/${scene}&modules=${MODS}&game=pause&cmd=enterProvince:province=25&t=${t}`;

// по сцене на школу + вне сфер: кадр, где заклинание в ufoList (scenarios.md, how-to-run.md)
for (const [scene, t] of [['sun1', 335], ['moon3', 470], ['stars4', 500], ['nature6', 300], ['soul4', 500], ['vampire1', 420]] as const) {
  test(`magic-exact: ${scene} @${t} — заклинание ufoList совпадает с эталоном, шаг кадра`, async ({ page, request }) => {
    const idx = await (await request.get('/lab-work/index.json')).json() as Record<string, string>;
    test.skip(idx[`27-verify-magic/lab/${scene}.json`] !== 'ok', `нет записи эталона ${scene} в work/ (lab-slice.ts)`);
    const errors = watchErrors(page);
    await page.goto(url(scene, t));
    await expect(page.locator('#be-frame')).toHaveText(String(t), { timeout: 90_000 });
    await expect(page.locator('#be-status')).toHaveAttribute('data-v', 'match');
    await expect(page.locator('#me-status')).toHaveAttribute('data-v', 'match');
    await expect(page.locator('#me-spells')).toBeVisible();
    await page.locator('#step').click();
    await expect(page.locator('#be-frame')).toHaveText(String(t + 1));
    await expect(page.locator('#me-status')).toHaveAttribute('data-v', 'match');
    expect(errors).toEqual([]);
  });
}

test('magic-exact: записи нет — сказано, не падает', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=magic-exact&state=built/fight-5v5&modules=combat=original&t=1`);
  await expect(page.locator('#me-norecord')).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});
