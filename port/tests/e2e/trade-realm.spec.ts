// Этап 16, кусок Б: торговля целиком на /play.html — Prophecy → провинция 25 → Escape → Realm; в новой партии своих
// отрядов-караванов нет (лам нет: лагерь Caravan Camp и ламы — консолью эталона), поэтому тест кладёт в партию отряд
// игрока у города 25 из людей провинции (торговец и 3 ламы — как T набора C0 этапа 10) и делает 31 своей ❓ (не путь игрока).
// Дальше — путь игрока мышью: клик по городу — отряд выделен (режим 3), правый клик по 31 — Caravan Command Panel, «Go there
// and exchange goods» — Transportation Panel Tharm2, переключатели, Exit — маршрут caravanTrade исполнен (команды отряда);
// снова клик по отряду — выделен, ещё клик — Tharm1: ▲ кукурузы — груз +1 (caravanCargo); Exit.
// Состояние — отладочные крючки window.__theo.shell() и window.theo (только чтение, кроме подготовки отряда).
import { expect, test, type Page } from '@playwright/test';

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { px: b.x + (x + 0.5) * b.width / 800, py: b.y + (y + 0.5) * b.height / 600 };
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const { px, py } = await at(page, x, y);
  await page.mouse.move(px, py);
  await page.waitForTimeout(150);
  await page.mouse.down({ button });
  await page.waitForTimeout(100);
  await page.mouse.up({ button });
  await page.waitForTimeout(250);
}
async function key(page: Page, k: string) { await page.keyboard.press(k); await page.waitForTimeout(200); }
type Rp = { mode: number; sel?: number[]; unitCmd?: { unit: number; province: number; enabled: Record<string, boolean> } | null; trade?: { unit: number; mode: number; province: number } | null };
const rp = (page: Page) => page.evaluate(() => ((window as never as { __theo: { shell(): { realmPanels?: Rp } } }).__theo.shell().realmPanels ?? { mode: 0 }) as Rp);
type U = { cmds: { items: { cls: string }[] }; unkA4: number[]; fields: number[] };
const unitOf = (page: Page, i: number) => page.evaluate(k => {
  const u = (window as never as { theo: { game: { state: { save: { game: { realm: { realmUnits: { items: U[] } } } } } } } }).theo.game.state.save.game.realm.realmUnits.items[k];
  return { cmds: u.cmds.items.map(c => c.cls), corn: u.unkA4[0] | (u.unkA4[1] << 8), traders: u.fields[13], capacity: u.fields[9] };
}, i);

const TOWN25 = { x: 421, y: 358 }, TOWN31 = { x: 389, y: 379 }; // города на экране (поля + (0, 23))
const CMD_TRADE = { x: 0xb4 + 0x8a + 22, y: 0x78 + 0x1b + 20 }; // Caravan Command Panel (0xb4, 0x78): кнопка 3
const EXIT = { x: 72 + 300 + 27, y: 46 + 0x1dd + 12 }; // Transportation Panel (72, 46): Exit (0x12c, 0x1dd)
const HERE_WOOD = { x: 312 + 0x82 + 6, y: 93 + 0x4e + 2 * 29 + 7 }; // Tharm2: «грузить здесь» дерево
const UP_CORN = { x: 414, y: 171 }; // Tharm1: ▲ ящика кукурузы

test('торговля: отряд → Caravan Command Panel → Tharm2 → маршрут; Tharm1 → груз', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 30_000 });
  await key(page, 'Escape');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm');

  // подготовка ❓: отряд игрока в городе 25 — копии людей провинции с кастами торговец (0x20) и лама (0x1c); 31 — своя
  const i = await page.evaluate(() => {
    type Man = { casteField: number; caste: number; index: number; building: number } & Record<string, unknown>;
    const g = (window as never as { theo: { game: { state: { save: { game: { realm: {
      provinces: { items: { town: number; owner: number; men: { singles: Man[] }[] }[] }; crosses: { items: { fields: number[] }[] };
      realmUnits: { items: unknown[] } } } } } } } }).theo.game.state.save.game.realm;
    const p = g.provinces.items[25], c = g.crosses.items[p.town].fields, base = p.men[0].singles[0];
    let k = 60000;
    const mk = (caste: number): Man => ({ ...structuredClone(base), caste, casteField: caste, index: k++, building: 0 });
    const men = [mk(0x20), mk(0x1c), mk(0x1c), mk(0x1c)];
    g.provinces.items[31].owner = 0;
    g.realmUnits.items.push({ cmds: { step: 3, items: [{ cls: 'cUCMDWait', unk14: 1, unk4: 0, unk10: 0 }] }, currentCmd: 0, unkA4: new Array(0x1c).fill(0), unkC4: 60,
      province: 0, men: { groups: [], singles: men }, id: p.town + 1, fields: [26, 3, 0, 1, 0, 1, 4, 0, 0, 60, c[0], c[1], 0, 1],
      unk28: [0, 0, 0, 0, 0, 0], unk2e: [0, 0, 0, 0, 0, 0], tail: [0, 0, 0, 0, 0] });
    return g.realmUnits.items.length - 1;
  });

  await clickAt(page, TOWN25.x, TOWN25.y);
  expect(await rp(page)).toMatchObject({ mode: 3, sel: [i] });
  await clickAt(page, TOWN31.x, TOWN31.y, 'right');
  expect((await rp(page)).unitCmd).toMatchObject({ unit: i, province: 31, enabled: { trade: true, enter: false } });
  await clickAt(page, CMD_TRADE.x, CMD_TRADE.y);
  expect((await rp(page)).trade).toMatchObject({ unit: i, mode: 2, province: 31 });
  await clickAt(page, HERE_WOOD.x, HERE_WOOD.y);
  await clickAt(page, EXIT.x, EXIT.y);
  await page.waitForTimeout(300);
  expect((await rp(page)).trade ?? null).toBeNull();
  expect((await unitOf(page, i)).cmds).toEqual(['cUCMDTrade', 'cUCMDTrade', 'cUnitCMDLast']);

  await clickAt(page, TOWN25.x, TOWN25.y); // выделить
  await clickAt(page, TOWN25.x, TOWN25.y); // выделенный — Transportation Panel без провинции: Tharm1
  expect((await rp(page)).trade).toMatchObject({ unit: i, mode: 1 });
  // этап 38 (строка 20): ▲ ящика груза — cVOValueBox, разгон зажатой стрелки по кадрам оболочки (cVOValueBox::vslot2): щелчок
  // 100 мс — F кадров с нажатой; груз = сумма шагов за F кадров + 1 при отпускании (1…4 кадра → 1, 5…8 → 2) — F считаем в странице
  await page.evaluate(() => {
    const w = window as never as { theo: { tick(dt: number): void }; __t: number; __m: Record<string, number> };
    w.__t = 0; w.__m = {};
    const orig = w.theo.tick.bind(w.theo);
    w.theo.tick = (dt: number) => { w.__t++; orig(dt); };
    window.addEventListener('mousedown', () => { w.__m.down = w.__t; }, true);
    window.addEventListener('mouseup', () => { w.__m.up = w.__t; }, true);
  });
  await clickAt(page, UP_CORN.x, UP_CORN.y);
  await page.waitForTimeout(300);
  const F = await page.evaluate(() => { const m = (window as never as { __m: Record<string, number> }).__m; return m.up - m.down; });
  let d = 40, w = 4, want = 1; // число: vslot2 0x8080740 — d = 0x28, w = 4; +1 — отпускание (Notify 0x80806a0)
  for (let k = 0; k < F; k++) { const old = w; w -= 1; if (old === 0) { d = Math.max(1, Math.floor(9 * d / 10)); w = Math.floor(d / 10); want += Math.floor(20 / (d + 1)) + 1; } } // число: то же
  expect((await unitOf(page, i)).corn).toBe(want); // до этапа 38 — всегда 1 (повтора не было)
  await clickAt(page, EXIT.x, EXIT.y);
  expect((await rp(page)).trade ?? null).toBeNull();
  expect(errors).toEqual([]);
});

test('лаборатория: виды торговли открываются', async ({ page }) => {
  for (const [v, st] of [['realm-unitreq', 'built/trade-four'], ['realm-unitcmd', 'built/trade-trader'], ['realm-trade', 'built/trade-cargo']]) {
    await page.goto(`/?view=${v}&state=${st}&dest=31&modules=realm=original`);
    await expect(page.locator('canvas#frame')).toHaveAttribute('data-screen', v, { timeout: 60_000 });
  }
});
