// Этап 44, критерий 5: дымовой прогон вида лаборатории `ai2` (свой ИИ: провинция в хозяйстве) — кадр закрытой провинции
// своего племени на canvas, таблицы, журнал решений. Под ai=own время идёт («пуск», скорость ×N): свой ИИ ставит людей на
// работы и строит (команды в журнале — «исполнено»); с оригинальным ИИ журнал пуст.
import { expect, test, type Page } from '@playwright/test';

const OWN = 'modules=economy=original,combat=original,magic=original,realm=original,ai=own,missions=original,sound=original';
const ORIG = OWN.replace('ai=own', 'ai=original');

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

test('вид ai2: ai=own, пуск ×4 — люди на работах, стройка Hut, команды исполнены; кадр провинции', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=ai2&state=built/ai2-no-wood&${OWN}&scale=20&speed=4&play=1`);
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'ai2', { timeout: 90_000 });
  await expect(page.locator('#ai2-impl')).toHaveText('own');
  await expect(page.locator('#ai2-tribe')).toHaveText('4');
  await expect(page.locator('#ai2-maps')).toHaveText(/^(\d+)\/\1$/);
  await expect(page.locator('#ai2-journal tr[data-type="assignWorkers"]').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#ai2-journal tr[data-type="build"]').first()).toContainText('Hut', { timeout: 90_000 });
  await expect(page.locator('#ai2-counts [data-k="rejected"]')).toHaveText('0');
  await expect(page.locator('#frame-status')).toContainText('свой ИИ: провинция');
  expect(Number(await page.locator('#ai2-tribes tr[data-tribe="4"] [data-k="work"]').textContent())).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('вид ai2: ссылка на другую провинцию племени; ai=original — журнал пуст, «сутки» идут', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=ai2&state=built/ai2-start&${OWN}&scale=100&tribe=1`);
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'ai2', { timeout: 90_000 });
  const first = await page.locator('#ai2-prov').textContent();
  await page.locator('#ai2-provs a').first().click();
  await expect(page.locator('#ai2-prov')).not.toHaveText(first!, { timeout: 60_000 });
  await page.goto(`/?view=ai2&state=built/ai2-start&${ORIG}&scale=100`);
  await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', 'ai2', { timeout: 90_000 });
  await expect(page.locator('#ai2-impl')).toHaveText('original');
  const day0 = await page.locator('#ai2-day').textContent();
  await page.locator('#step-day').click();
  await expect(page.locator('#ai2-day')).not.toHaveText(day0!);
  await expect(page.locator('#ai2-counts [data-k="total"]')).toHaveText('0');
  expect(errors).toEqual([]);
});
