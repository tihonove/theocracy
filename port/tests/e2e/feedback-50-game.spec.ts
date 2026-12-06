// Этап 50, реализатор К (stages/50-province-enter-2/out/feedback-10.md) — вводом на /play.html (мышь и клавиши); крючок theo —
// только чтение.
//   п. 10: built/fb50-hut-soldier → .tsg → Load → 25 → стрелкой вправо до хижины 462 → рамка вокруг копейщика у её двери →
//          правый щелчок по хижине: копейщик входит и через кадр после шага выходит сам (чужая для него хижина — FUN_081b4140),
//          встаёт в клетку, откуда вошёл (FUN_081b4360) ✅ c/hut-wait. До этапа 50 сидел внутри.
// Запуск: cd port && E2E_PORT=5188 npx playwright test -c playwright.k50.config.ts
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, settled, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HUT = 462, SOLDIER = 759; // число: хижина 25, копейщик состояния fb50-hut-soldier

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
async function dragAt(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const a = await pt(page, x0, y0), b = await pt(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(80);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 }); await page.waitForTimeout(80);
  await page.mouse.up(); await page.waitForTimeout(200);
}
const screen = (page: Page) => page.locator('#state');
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
type Look = { view: { x: number; y: number }; sel: number[]; man: { x: number; y: number; building: number; mode: number }; hut: { x: number; y: number; workers: number[] } };
/** Копейщик, хижина 462, камера и выделение — крючок theo, только чтение. */
const look = (page: Page) => page.evaluate(([hut, idx]) => {
  type L = { index: number; building: number; x: number; y: number; combat?: { rt: { mode: number } } };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedMen: number[] } | null };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; x: number; y: number; workers: number[] }[];
      men: ({ groups: { leader: L; members: L[] }[]; singles: L[] } | null)[] }[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[25];
  const b = p.buildings.find(x => x.index === hut)!;
  const m = p.men.flatMap(l => (l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : [])).find(x => x.index === idx)!;
  return { view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: [...(t.shell.prov?.selectedMen ?? [])],
    man: { x: m.x, y: m.y, building: m.building, mode: m.combat?.rt.mode ?? -1 }, hut: { x: b.x, y: b.y, workers: [...b.workers] } } as Look;
}, [HUT, SOLDIER] as const);
const scrMan = (v: { x: number; y: number }, m: { x: number; y: number }) => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x, y: 10 * m.y - v.y + 30 }); // число: MAN_W, MAN_H/2, окно 0x1e
const scrCell = (v: { x: number; y: number }, X: number, Y: number) => ({ x: X * 96 - (Y & 1 ? 48 : 0) + 48 - v.x, y: Y * 30 - v.y + 30 }); // число: клетка 96 × 30
const inGame = (page: Page) => page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 90_000 });

/** Лаборатория → .tsg → /play.html → Load → слот 1 → правый щелчок по 25. */
async function loadAndEnter(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page); // этап 54: партия из слота загружена
  await page.waitForTimeout(1000);
  await clickAt(page, 421, 352, 'right'); // 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await inGame(page);
  await entered(page, 25); // этап 54: shell.prov есть, но ядро ещё может быть вне провинции
  await untilFrames(page, 18); // прежние 1500 мс
}

test('п. 10: копейщик, посланный в чужую хижину, входит и сам выходит — на клетку, откуда вошёл (✅ c/hut-wait)', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await loadAndEnter(page, info, 'fb50-hut-soldier');
  const cell = () => look(page).then(q => scrCell(q.view, q.hut.x, q.hut.y + 1)); // клетка следа (x, y + 1)
  if ((await cell()).x > 520) { // число: хижина правее окна — стрелкой вправо, как человек
    await page.keyboard.down('ArrowRight');
    let last = -1;
    await expect.poll(async () => { const x = (await cell()).x; const done = x < 480 || x === last; last = x; return done; }, { timeout: 60_000, intervals: [300] }).toBe(true); // число: в окне карты
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(300);
  }
  let s = await look(page);
  const door = { x: s.man.x, y: s.man.y };
  expect(s.man.building).toBe(0);
  const a = scrMan(s.view, s.man);
  await dragAt(page, a.x - 14, a.y - 30, a.x + 14, a.y + 8); // число: рамка вокруг фигурки
  s = await look(page);
  expect(s.sel).toEqual([SOLDIER]);
  const c = await cell();
  expect(c.x).toBeLessThan(590); // число: окно карты (боковая панель справа)
  await info.attach('1-door', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await clickAt(page, c.x, c.y, 'right');
  await expect.poll(async () => (await look(page)).man.building, { timeout: 60_000, intervals: [100] }).toBe(HUT); // вошёл
  await info.attach('2-inside', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await expect.poll(async () => (await look(page)).man.building, { timeout: 30_000, intervals: [100] }).toBe(0); // вышел сам (до этапа 50 — сидел)
  s = await look(page);
  expect([s.man.x, s.man.y]).toEqual([door.x, door.y]); // FUN_081b4360: клетка до входа свободна — она
  expect(s.hut.workers).not.toContain(SOLDIER);
  await info.attach('3-out', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await page.waitForTimeout(3000); // число: мс — снаружи и стоит (простой), обратно не идёт
  expect((await look(page)).man.building).toBe(0);
  expect(errors).toEqual([]);
});
