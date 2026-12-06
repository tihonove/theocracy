// Дымовой прогон окон этапа 14, кусок В на /play.html (критерий 12): каждое окно открывается и закрывается как в оригинале —
// выход из меню (Exit → cConfirmVO; Escape/No), выход из Realm (кнопка (95, 13) и Escape → cVOExit; No/Escape; Yes — меню),
// выход из провинции (чужие люди — окно cVOProvExit; Return → подтверждение бегства; Escape — назад; Cancel), строка
// ввода имени сохранения (Home/End, набор, BackSpace; Cancel). Состояние — window.__theo.shell() (только чтение); чужие люди
// для окна провинции подкладываются в партию через window.theo (как консоль эталона `man spearman 1 10`).
import { expect, test, type Page } from '@playwright/test';
import { entered } from './helpers/wait.ts';

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { px: b.x + (x + 0.5) * b.width / 800, py: b.y + (y + 0.5) * b.height / 600 };
}
async function clickAt(page: Page, x: number, y: number) {
  const { px, py } = await at(page, x, y);
  await page.mouse.move(px, py);
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.waitForTimeout(200);
}
async function key(page: Page, k: string) { await page.keyboard.press(k); await page.waitForTimeout(200); }
type Shell = { screen: string; windows?: { menuExit?: boolean; provExit?: { confirm: string | null } | null }; realmPanels?: { exit?: boolean };
  saveName: string | null; nameEdit?: { pos: number } };
const shell = (page: Page) => page.evaluate(() => (window as never as { __theo: { shell(): Shell } }).__theo.shell());
const screen = (page: Page) => page.locator('#state');

test('окна выхода и строка ввода имени открываются и закрываются', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });

  // меню: Exit → окно; Escape (No) — закрыть
  await clickAt(page, 40, 560);
  expect((await shell(page)).windows?.menuExit).toBe(true);
  await key(page, 'Escape');
  expect((await shell(page)).windows?.menuExit).toBe(false);

  // провинция: без чужих Escape — сразу Realm; с чужими — окно
  await clickAt(page, 60, 261); // Prophecy
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 30_000 });
  await entered(page, 25); // этап 54: data-screen=game ставится до старта партии и входа ядра — theo.game мог быть null
  await page.evaluate(() => {
    const app = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { men: { singles: { tribe: number }[] }[] }[] } } } } } } } }).theo;
    const p = app.game.state.save.game.realm.provinces.items[25];
    p.men[1].singles.push(...p.men[0].singles.slice(0, 10).map(m => ({ ...structuredClone(m), tribe: 1 })));
  });
  await key(page, 'Escape');
  expect((await shell(page)).windows?.provExit?.confirm).toBeNull();
  await key(page, 'Enter'); // Return = Escape (бегство) → подтверждение
  expect((await shell(page)).windows?.provExit?.confirm).toBe('escape');
  await key(page, 'Escape'); // No
  expect((await shell(page)).windows?.provExit?.confirm).toBeNull();
  await clickAt(page, 500, 332); // Cancel
  expect((await shell(page)).windows?.provExit).toBeNull();
  await clickAt(page, 95, 13); // кнопка map.raw — то же окно
  expect((await shell(page)).windows?.provExit?.confirm).toBeNull();
  await clickAt(page, 433, 332); // Emulate → подтверждение эмуляции
  expect((await shell(page)).windows?.provExit?.confirm).toBe('emulate');
  await key(page, 'Escape'); // No
  expect((await shell(page)).windows?.provExit?.confirm).toBeNull();
  await key(page, 'Escape');
  expect((await shell(page)).windows?.provExit).toBeNull();
  // уйти в Realm: убрать чужих — и одиночек, и отряды (тактический ИИ этапа 17 за эти кадры собирает подложенных в команды:
  // часть одиночек уходит в отряд к командиру)
  await page.evaluate(() => {
    const app = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: unknown[]; singles: unknown[] }[] }[] } } } } } } } }).theo;
    const l = app.game.state.save.game.realm.provinces.items[25].men[1];
    l.groups.length = 0;
    l.singles.length = 0;
  });
  await key(page, 'Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');

  // Realm: Escape → cVOExit; Escape — No; кнопка → окно, No
  await key(page, 'Escape');
  expect((await shell(page)).realmPanels?.exit).toBe(true);
  await key(page, 'Escape');
  expect((await shell(page)).realmPanels?.exit).toBe(false);
  await clickAt(page, 95, 13);
  expect((await shell(page)).realmPanels?.exit).toBe(true);
  await clickAt(page, 433, 332); // No
  expect((await shell(page)).realmPanels?.exit).toBe(false);

  // строка ввода имени: Save → слот → End, BackSpace ×3, набор; Cancel
  await clickAt(page, 120, 13);
  await expect(screen(page)).toHaveAttribute('data-screen', 'save');
  await clickAt(page, 400, 156);
  const date = (await shell(page)).saveName!;
  expect((await shell(page)).nameEdit?.pos).toBe(0);
  await key(page, 'End');
  for (let i = 0; i < 3; i++) await key(page, 'Backspace');
  await key(page, 'x');
  expect((await shell(page)).saveName).toBe(date.slice(0, -3) + 'x');
  await key(page, 'Home');
  expect((await shell(page)).nameEdit?.pos).toBe(0);
  await clickAt(page, 431, 330); // Cancel окна имени
  expect((await shell(page)).saveName).toBeNull();
  await clickAt(page, 400, 481); // Cancel списка
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');

  // Realm: Escape → Yes (Return) — меню
  await key(page, 'Escape');
  await key(page, 'Enter');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  expect(errors).toEqual([]);
});

test('лаборатория: виды окон открываются с состоянием init и built/prov-hostiles', async ({ page }) => {
  for (const [v, st] of [['win-exit-realm', 'init'], ['win-exit-prov', 'built/prov-hostiles'], ['win-exit-menu', 'init'], ['win-editrow', 'init'], ['win-cursor', 'init']]) {
    await page.goto(`/?view=${v}&state=${st}`);
    await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', v, { timeout: 30_000 });
  }
});
