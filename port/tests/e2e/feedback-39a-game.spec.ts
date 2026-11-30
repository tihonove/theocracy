// Этап 39, реализатор А (stages/39-province-enter/out/feedback-a.md) — вводом на /play.html (мышь и клавиши, как играет
// человек). Крючок theo — только чтение (экран, люди, постройки).
//  9. Лаборатория: built/fb39-hut-carriers (лесопилка 462 с 8 рабами внутри, Realm) → «сохранить .tsg» → /play.html → Load →
//     правый щелчок по 25: часть рабов внутри (n − q по квоте носильщиков), остальные — на карте, носильщики на пути к складу
//     (Building_CanTakeWorker / FUN_081b7c40) ✅ трасса эталона s3-built (кадр 0 — 112 из 112). До этапа — все 8 внутри.
// 11. Новая партия (Prophecy → Ok) → 2 с → Escape: копейщики 55 и 1458 перенесены в рамку малой карты — (73, 120) и (60, 327)
//     (ReplaceToSmallMap FUN_081c98d0) ✅ Y.tsg эталона. Снова вход — стоят там же ✅ b36-*-reenter.
// node-двойник — tests/feedback-39a.test.ts.
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HUT = 462, SLAVES = 8; // число: лесопилка 25 новой партии и рабов на ней (states/built/feedback-39a.ts)
const HOME_ON_REALM = [421, 352] as const; // число: 25 на карте Realm

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
const screen = (page: Page) => page.locator('#state');
type M = { index: number; building: number; workBuilding?: number; x: number; y: number; work?: { cmd: { target: number } | null } };
/** Люди 25 племени 0: номер, постройка, место работы, клетка, есть ли команда носильщика — крючок theo, только чтение. */
const men = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: {
    men: ({ groups: { leader: M; members: M[] }[]; singles: M[] } | null)[] }[] } } } } } } } }).theo;
  const l = t.game.state.save.game.realm.provinces.items[25].men[0]!;
  return [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]
    .map(m => ({ index: m.index, building: m.building, work: m.workBuilding ?? 0, x: m.x, y: m.y, carrier: !!m.work?.cmd }));
});
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
const inProvince = async (page: Page) => {
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 90_000 }); // вход исполнен
  await page.waitForTimeout(500);
};
async function enterHome(page: Page) {
  await clickAt(page, ...HOME_ON_REALM, 'right');
  await inProvince(page);
}

test('строка 9: лесопилка с 8 рабами — при входе часть внутри, остальные носильщики на пути (FUN_081ca040)', async ({ page }, info: TestInfo) => {
  test.setTimeout(420_000);
  const errors = errorsOf(page);
  await page.goto(`/?view=play&state=built/fb39-hut-carriers&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fb39-hut-carriers', { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  const before = (await men(page)).filter(m => m.work === HUT);
  expect(before.length).toBe(SLAVES);
  expect(before.every(m => m.building === HUT)).toBe(true); // в Realm — все внутри
  await enterHome(page);
  const after = (await men(page)).filter(m => m.work === HUT);
  const inside = after.filter(m => m.building === HUT), out = after.filter(m => m.building === 0);
  expect(inside.length).toBeGreaterThan(0);
  expect(out.length).toBeGreaterThan(0); // до правки: 0 — все внутри
  expect(inside.length + out.length).toBe(SLAVES);
  expect(out.every(m => m.x !== 0xffff && m.carrier)).toBe(true); // число: 0xffff — места нет; на карте и с командой носильщика
  await info.attach('carriers', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('строка 11: новая партия → Escape — копейщики 55 и 1458 в рамке малой карты; снова вход — там же', async ({ page }, info: TestInfo) => {
  test.setTimeout(300_000);
  const errors = errorsOf(page);
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await inProvince(page);
  const pos = async () => Object.fromEntries((await men(page)).filter(m => m.index === 55 || m.index === 1458).map(m => [m.index, `${m.x},${m.y}`])); // число: копейщики
  expect(await pos()).toEqual({ 55: '71,114', 1458: '58,332' }); // число: после входа ✅ трасса этапа 32
  await page.waitForTimeout(2000); // число: мс — ≈ 2 с, как у эталона (Y.tsg)
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  expect(await pos()).toEqual({ 55: '73,120', 1458: '60,327' }); // число: ✅ Y.tsg эталона; до правки — на месте
  await enterHome(page);
  expect(await pos()).toEqual({ 55: '73,120', 1458: '60,327' }); // число: ✅ b36-*-reenter
  await info.attach('reenter', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
