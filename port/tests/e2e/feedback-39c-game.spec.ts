// Этап 39, реализатор В (stages/39-province-enter/out/feedback-c.md) — вводом на /play.html (мышь и клавиши); крючок theo —
// только чтение. Точки — как у эталона (stages/39-province-enter/src/exit_oracle.py).
//   п. 16: Prophecy → 25 → рамка march → нажатие правой (450, 470) и Escape в одной задаче браузера (два DOM-события подряд —
//          как «одной пачкой» у эталона c/esc): в Realm никто не перенесён — приказ не исполнен (✅ c/esc);
//   п. 12 (вместимость): Prophecy → 25 → рамка march → стрелкой вправо до хижины 462 → правый щелчок по ней → Escape: в хижине
//          8 (мест 8), остальные — снаружи (✅ c/hut);
//   п. 12 (mode 3): built/fb39c-mitem → .tsg → Load → 25 → рамка вокруг копейщика → правый щелчок по предмету → Escape: копейщик
//          в клетке предмета и с предметом 27, предмета на земле нет (✅ c/mitem).
// Запуск: cd port && npx playwright test -c playwright.c39.config.ts (дев-сервер на 5187).
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const MARCH = { x0: 25, y0: 185, x1: 310, y1: 375 }; // число: рамка march.txt эталона
const FAR = { x: 450, y: 470 }; // число: правый щелчок c/esc
const HUT = 462, ITEM = 27; // число: хижина 25 (init.dat), Spears of Lightning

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
type Man = { index: number; tribe: number; caste: number; building: number; x: number; y: number; items: number[]; doing: number };
type Look = { view: { x: number; y: number }; sel: number[]; men: Man[]; hut: { x: number; y: number; workers: number[] } };
/** Люди 25 (все племена), хижина 462, камера и выделение — крючок theo, только чтение. */
const look = (page: Page) => page.evaluate(hut => {
  type L = { index: number; tribe: number; caste: number; building: number; x: number; y: number; items: { type: number }[]; doing: number };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedMen: number[] } | null };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; x: number; y: number; workers: number[] }[];
      men: ({ groups: { leader: L; members: L[] }[]; singles: L[] } | null)[] }[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[25];
  const b = p.buildings.find(x => x.index === hut)!;
  const men = p.men.flatMap(l => (l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : [])).map(m => ({ index: m.index,
    tribe: m.tribe, caste: m.caste, building: m.building, x: m.x, y: m.y, items: m.items.map(i => i.type), doing: m.doing }));
  return { view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: [...(t.shell.prov?.selectedMen ?? [])], men, hut: { x: b.x, y: b.y, workers: [...b.workers] } } as Look;
}, HUT);
/** Клетка людей → экран ближнего вида (мир − камера + окно (0, 0x1e)). */
const scrMan = (v: { x: number; y: number }, m: { x: number; y: number }) => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x, y: 10 * m.y - v.y + 30 }); // число: MAN_W, MAN_H/2, окно 0x1e
/** Клетка карты (X, Y) → экран ближнего вида (96 × 30). */
const scrCell = (v: { x: number; y: number }, X: number, Y: number) => ({ x: X * 96 - (Y & 1 ? 48 : 0) + 48 - v.x, y: Y * 30 - v.y + 30 }); // число: клетка 96 × 30
const inGame = (page: Page) => page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 90_000 });

async function newGame(page: Page) {
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await inGame(page);
  await page.waitForTimeout(500);
}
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
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await page.waitForTimeout(1000);
  await clickAt(page, 421, 352, 'right'); // 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await inGame(page);
  await page.waitForTimeout(1500);
}
async function escape(page: Page) {
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.waitForTimeout(500);
}

test('п. 16: правая кнопка и Escape в одной задаче браузера — приказ не исполнен, никто не перенесён (✅ c/esc)', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = errorsOf(page);
  await newGame(page);
  await dragAt(page, MARCH.x0, MARCH.y0, MARCH.x1, MARCH.y1);
  const s0 = await look(page);
  expect(s0.sel.length).toBe(41); // число: рамка march
  const p = await pt(page, FAR.x, FAR.y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(200);
  // нажатие правой и Escape — два настоящих DOM-события подряд, без кадра между ними (как «down 3, key Escape» эталона)
  await page.evaluate(({ x, y }) => {
    document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y, button: 2, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  }, p);
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.mouse.up({ button: 'right' });
  const s1 = await look(page);
  const before = new Map(s0.men.map(m => [m.index, `${m.x},${m.y},${m.building}`]));
  const moved = s1.men.filter(m => before.get(m.index) !== `${m.x},${m.y},${m.building}`).map(m => m.index).sort((a, b) => a - b);
  expect(moved).toEqual([55, 1458]); // число: только копейщики у края — ReplaceToSmallMap; 41 выделенный стоит (до этапа 39 — тоже)
  expect(errors).toEqual([]);
});

test('п. 12: рамку march — в хижину 462 и Escape — войдут восемь, мест 8 (✅ c/hut)', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await newGame(page);
  let s = await look(page);
  expect(s.hut.workers.length).toBe(0);
  await dragAt(page, MARCH.x0, MARCH.y0, MARCH.x1, MARCH.y1);
  s = await look(page);
  const sel = s.sel;
  expect(sel.length).toBeGreaterThan(2);
  const cell = () => look(page).then(q => scrCell(q.view, q.hut.x, q.hut.y + 1)); // клетка следа (x, y + 1)
  if ((await cell()).x > 520) { // число: хижина правее окна — стрелкой вправо, как человек
    await page.keyboard.down('ArrowRight');
    let last = -1; // камера упирается в край мира — ждать, пока перестанет ехать или хижина не окажется в окне
    await expect.poll(async () => { const x = (await cell()).x; const done = x < 480 || x === last; last = x; return done; }, { timeout: 60_000, intervals: [300] }).toBe(true); // число: в окне карты
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(300);
  }
  const c = await cell();
  expect(c.x).toBeLessThan(590); // число: окно карты (боковая панель справа)
  await info.attach('1-hut', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await clickAt(page, c.x, c.y, 'right');
  await escape(page);
  s = await look(page);
  expect(s.hut.workers.length).toBe(8); // число: HUT_ROOM_FOR_PEOPLE; до этапа 39 — все посланные
  expect(s.hut.workers.every(i => sel.includes(i))).toBe(true);
  expect(errors).toEqual([]);
});

test('п. 12: «подобрать» предмет и Escape — копейщик в клетке предмета и с ним (✅ c/mitem)', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await loadAndEnter(page, info, 'fb39c-mitem');
  let s = await look(page);
  const it = s.men.find(m => m.caste === 5 && m.tribe === 9 && m.doing !== 10)!; // число: cMitemObj, племя 9, не призрак
  const sp = s.men.filter(m => m.caste === 1 && m.tribe === 0 && !m.building)
    .map(m => ({ m, d: Math.abs(m.x - it.x) + Math.abs(m.y - it.y) })).sort((a, b) => a.d - b.d)[0].m; // число: каста 1 — копейщик, ближайший
  const a = scrMan(s.view, sp), b = scrMan(s.view, it);
  await dragAt(page, a.x - 30, a.y - 40, a.x + 30, a.y + 16); // число: рамка вокруг фигурки (как carrier.py)
  s = await look(page);
  expect(s.sel).toContain(sp.index);
  const sel = s.sel;
  await info.attach('1-mitem', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await clickAt(page, b.x, b.y - 6, 'right'); // число: по фигурке предмета
  await escape(page);
  s = await look(page);
  const sp2 = s.men.find(m => sel.includes(m.index) && m.items.includes(ITEM))!; // подбирает один из выделенных
  expect(sp2).toBeDefined(); // до этапа 39 — никто, предмет лежит
  expect([sp2.x, sp2.y]).toEqual([it.x, it.y]);
  expect(s.men.find(m => m.index === it.index)?.doing ?? 10).toBe(10); // число: предмет — призрак (Man_Vaporize)
  expect(errors).toEqual([]);
});
