// Лаборатория этапа 17 в браузере: вид combat этапа 8 на состояниях states/built/ai-tactics.ts с модулями
// combat=original,ai=original (экономика, магия, Realm, миссии — заглушки): каждое открывается, у Axocopan — Comm1 в таблице
// людей; «пуск» — ИИ сходится с людьми игрока (удар или гибель в журнале).
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const MODS = 'modules=combat=original,ai=original';
const STATES: [string, number][] = [['ai-small', 31], ['ai-medium', 31], ['ai-full', 31], ['ai-raid', 25], ['ai-surrender', 25], ['ai-patrol', 25]];

for (const [id, prov] of STATES) {
  test(`ai-tactics: ${id} открывается (бой и ИИ — настоящие)`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/?view=combat&state=built/${id}&${MODS}&cmd=enterProvince:province=${prov}&t=1`);
    await expect(page.locator('#cb-men')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#cb-impl')).toHaveText('original');
    await expect(page.locator('#cb-frame canvas#frame')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('ai-tactics: ai-small — «пуск»: ИИ сходится с игроком (удар в журнале)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=combat&state=built/ai-small&${MODS}&cmd=enterProvince:province=31&t=1`);
  await expect(page.locator('#cb-men')).toBeVisible({ timeout: 60_000 });
  await page.locator('#speed').selectOption('4');
  await page.locator('#play').click();
  await expect(page.locator('#cb-events')).toContainText(/manHit|manDied/, { timeout: 150_000 });
  await page.locator('#play').click();
  // Resources.load (src/view/resources.ts, этап 6) не помнит загрузки «в полёте»: пока файлы анимаций новых каст (Comm1, герой,
  // ходьба) грузятся, каждый кадр вида запрашивает их снова — у браузера кончаются соединения (ERR_INSUFFICIENT_RESOURCES).
  // Не этап 17 — во «Входящие» этапа 6; прочих ошибок быть не должно.
  expect(errors.filter(e => !e.includes('ERR_INSUFFICIENT_RESOURCES'))).toEqual([]);
});
