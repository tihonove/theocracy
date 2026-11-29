// Этап 36, замечание человека 16 — вводом на /play.html (мышь и клавиши, как играет человек); снимки — в отчёт теста.
//   Рамка вокруг войска, правый щелчок, через 0,5 с Escape, правый щелчок по 25 на карте Realm — снова в провинции:
//   после выхода идущие стоят в клетке цели (у оригинала тоже: cMan::ChangeToEmuMode ✅ b36-inside-esc), при входе —
//   расходятся по свободным клеткам (FUN_081ca040 → FUN_081cd500 ✅ b36-inside-reenter, b36-march-reenter).
// Точки — как у эталона (stages/36-feedback-6/src/oracle-b/*.txt, stages/34-feedback-4/src/oracle/march-esc.txt).
import { expect, test, type Page } from '@playwright/test';

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
async function dragAt(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const a = await pt(page, x0, y0), b = await pt(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
const screen = (page: Page) => page.locator('#state');
type Theo = { theo: { shell: { prov: { selectedMen: number[] } | null } } };
const W = (page: Page) => page;
const HOME = 25; // число: Halls of Freedom
const MARCH = [25, 185, 310, 375] as const; // число: рамка march.txt эталона
const HOME_ON_REALM = [421, 352] as const; // число: 25 на карте Realm (play.txt эталона)

async function newGame(page: Page) {
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as Theo).theo.shell.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
}
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
/** Клетки выделенных (`sel`) и клетки, где на карте стоят больше одного живого человека племени 0. */
const cells = (page: Page, sel: number[]) => W(page).evaluate(([sel, home]) => {
  type M = { index: number; tribe: number; x: number; y: number; building: number; cur: number[] };
  type L = { groups: { leader: M; members: M[] }[]; singles: M[] } | null;
  const p = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { men: L[] }[] } } } } } } } })
    .theo.game.state.save.game.realm.provinces.items[home];
  const all = p.men.flatMap(l => (l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []));
  const n = new Map<string, number>();
  for (const m of all) if (m.tribe === 0 && m.x !== 0xffff && m.building === 0 && m.cur[0] > 0) n.set(`${m.x},${m.y}`, (n.get(`${m.x},${m.y}`) ?? 0) + 1); // число: 0xffff — места нет
  return { mine: all.filter(m => sel.includes(m.index)).map(m => `${m.x},${m.y}`), stacked: [...n].filter(([, k]) => k > 1).map(([c, k]) => `${c}×${k}`) };
}, [sel, HOME] as const);

/** Рамка march, правый щелчок в (x, y), 0,5 с, Escape; выделенные. */
async function orderAndLeave(page: Page, x: number, y: number, info: { attach: (n: string, o: { body: Buffer; contentType: string }) => Promise<void> }): Promise<number[]> {
  await newGame(page);
  await dragAt(page, ...MARCH);
  const sel = await page.evaluate(() => [...(window as never as Theo).theo.shell.prov!.selectedMen]);
  expect(sel.length).toBe(41); // число: в рамке march
  await page.waitForTimeout(500);
  await clickAt(page, x, y, 'right');
  await page.waitForTimeout(500); // число: мс — как у эталона (0,5 с), никто не дошёл
  await info.attach('going', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  return sel;
}
async function reenter(page: Page) {
  await page.waitForTimeout(500);
  await clickAt(page, ...HOME_ON_REALM, 'right');
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as Theo).theo.shell.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
}

test('строка 16: щелчок внутри рамки и сразу Escape — после выхода все в одной клетке (как у оригинала), при входе расходятся', async ({ page }, info) => {
  const errors = errorsOf(page);
  const sel = await orderAndLeave(page, 200, 300, info); // число: внутри рамки выделенных — у всех одна цель
  const out = await cells(page, sel);
  expect(new Set(out.mine)).toEqual(new Set(['117,227'])); // число: клетка щелчка ✅ b36-inside-esc
  expect(out.stacked).toEqual(['117,227×41']); // число: 41 в одной клетке — так и у оригинала
  await reenter(page);
  const back = await cells(page, sel);
  expect(back.stacked).toEqual([]); // до правки — ['117,227×41']: «один юнит»
  expect(new Set(back.mine).size).toBe(41); // число: 41 разная клетка
  await info.attach('reenter', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('строка 16: правый щелчок вниз-вправо (450, 470) и Escape — 11 в клетке щелчка (непроходимая клетка цели), при входе расходятся', async ({ page }, info) => {
  const errors = errorsOf(page);
  const sel = await orderAndLeave(page, 450, 470, info); // число: march-esc.txt эталона
  const out = await cells(page, sel);
  expect(out.mine.filter(c => c === '125,241').length).toBe(11); // число: клетка щелчка ✅ b34-march-esc (до правки — 0: стояли на месте)
  await reenter(page);
  const back = await cells(page, sel);
  expect(back.stacked).toEqual([]); // до правки — 11 в (125, 241) и три пары
  expect(new Set(back.mine).size).toBe(41); // число: 41 разная клетка
  await info.attach('reenter', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
