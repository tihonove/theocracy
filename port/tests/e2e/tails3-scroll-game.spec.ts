// Этап 40, кусок В (критерий 12) — вводом на /play.html (мышь и клавиши, как играет человек): зажатие «−» касты выделенных,
// «выгнать» epm, Trash и обучение в Province Info; перетаскивание бегунков — окно лидеров TeamHandler, список отрядов cUnitReq.
// Формулы — src/input/repeat.ts (М1/М2) и view (ползунки), сверены с эталоном — tests/tails3-*.test.ts. Счёт кадров — в странице
// (обёртка app.tick; счётчик кадров провинции), отметки — в момент событий мыши (слушатели window в фазе захвата).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, pollFrames, slid } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
type W = { theo: { tick(dt: number): void; shell: Record<string, any>; game: { state: { screen: { frames?: number }; save: { game: { realm: { provinces: { items: any[] } } } } } } | null }; __t: number; __m: Record<string, number> };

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
async function installProbe(page: Page) {
  await page.evaluate(() => {
    const w = window as never as W;
    if (w.__m) return;
    w.__t = 0; w.__m = {};
    const t = w.theo, orig = t.tick.bind(t);
    t.tick = (dt: number) => { w.__t++; orig(dt); };
    const f = () => w.theo.game?.state.screen.frames ?? -1;
    window.addEventListener('mousedown', () => { w.__m.downF = f(); w.__m.downT = w.__t; }, true);
    window.addEventListener('mouseup', () => { w.__m.upF = f(); w.__m.upT = w.__t; }, true);
  });
}
const marks = (page: Page) => page.evaluate(() => ({ ...(window as never as W).__m }));
async function holdAt(page: Page, x: number, y: number, ms: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(300);
  await page.mouse.down(); await page.waitForTimeout(ms);
  await page.mouse.up(); await page.waitForTimeout(500);
}
async function dragAt(page: Page, x: number, y0: number, ys: number[]) {
  const p0 = await pt(page, x, y0);
  await page.mouse.move(p0.x, p0.y); await page.waitForTimeout(300);
  await page.mouse.down(); await page.waitForTimeout(200);
  for (const y of ys) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y, { steps: 4 }); await page.waitForTimeout(250); }
  await page.mouse.up(); await page.waitForTimeout(300);
}
const shell = <T>(page: Page, f: string): Promise<T> => page.evaluate(src => new Function('s', `return (${src})`)((window as never as W).theo.shell), f) as Promise<T>;

async function loadToRealm(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
}
async function enter25(page: Page) {
  await clickAt(page, 421, 352, 'right'); // 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForTimeout(1500);
  const p = await pt(page, 400, 300); // число: указатель над картой — клавиши провинции (как keys-layout-game)
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(500);
}
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

/** М1 «−» касты (4, 50, 20, 10000), накопитель с 0: 1 при нажатии + по кадру с 6-го (на 5-м накопитель 50 — не срабатывает). */
const m1icon = (F: number) => 1 + Math.max(0, F - 5); // число: a = 4, b = 50 — ABUTTON_DEFAULT; с acc 0 первый повтор на k = 5
/** М1 epm (5, 750, 40, 3000): 1 + max(0, F − 5). */
const m1bld = (F: number) => 1 + Math.max(0, F - 5); // число: a = 5 — ABUTTON_BLD
/** М2: Δ за F кадров + 1 при отпускании (cVOValueBox::vslot2 0x8080740). */
function m2(F: number): number {
  let d = 40, w = 4, v = 0; // число: vslot2 — d = 0x28, w = 4
  for (let i = 0; i < F; i++) { const old = w; w -= 1; if (old === 0) { d = Math.max(1, Math.floor(9 * d / 10)); w = Math.floor(d / 10); v += Math.floor(20 / (d + 1)) + 1; } } // число: то же
  return v + 1;
}

test('«−» касты выделенных: зажатие снимает по кадрам провинции (cVOManIcon)', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 't40-slaves-many');
  await enter25(page);
  await page.keyboard.press('Alt+s'); await page.waitForTimeout(800); // все рабы
  if (!(await shell<boolean>(page, 's.prov.panels?.side?.open'))) { await page.keyboard.press(' '); await page.waitForTimeout(1500); } // боковая панель — пробел (выезд)
  const n0 = await shell<number>(page, 's.prov.selectedMen.length');
  expect(n0).toBeGreaterThan(30);
  await installProbe(page);
  await holdAt(page, 690, 281, 1000); // «−» под значком раба (кнопка 0x5e в (683, 274), 14 × 14 ✅ память эталона)
  const m = await marks(page), F = m.upF - m.downF, n1 = await shell<number>(page, 's.prov.selectedMen.length');
  info.annotations.push({ type: '«−» касты', description: `F = ${F} кадров провинции, снято ${n0 - n1}, по формуле ${m1icon(F)}` });
  expect(F).toBeGreaterThanOrEqual(8); // число: 1 с при кадре 83 мс — 12 ± 4
  expect(n0 - n1).toBe(m1icon(F));
  expect(errors).toEqual([]);
});

test('epm «выгнать»: зажатие выводит по кадрам провинции (cVOBldMen)', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 't40-pyramid-slaves');
  await enter25(page);
  await entered(page, 25); // этап 54: data-screen=game ставится до входа ядра — до входа view = {0,0} (запасное), щелчок мимо окна карты
  const pyr = () => page.evaluate(() => {
    const t = (window as never as W).theo;
    const b = t.game!.state.save.game.realm.provinces.items[25].buildings.find((x: any) => (x.workers ?? []).filter((w: number) => w).length > 0 && x.type !== 0x34);
    return { index: b.index, x: b.x, y: b.y, inside: (b.workers as number[]).filter(w => w).length, view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: t.shell.prov?.selectedBuilding ?? null };
  });
  const p0 = await pyr();
  expect(p0.inside).toBe(6); // число: 6 рабов внутри
  const cx = p0.x + 1, cy = p0.y + 2; // число: клетка, где щелчок берёт пирамиду (порт, node: (x + 1, y + 2))
  const at = (v: { x: number; y: number }) => ({ x: cx * 96 - (cy & 1 ? 48 : 0) + 48 - v.x, y: cy * 30 - v.y + 30 }); // число: центр клетки ближнего вида
  const q = at((await pyr()).view);
  expect(q.x > 0 && q.x < 640 && q.y > 30 && q.y < 546).toBe(true); // число: окно карты (камера — из состояния)
  await clickAt(page, q.x, q.y);
  // выбор здания — трубой, в начале следующего кадра провинции; предел — прежние 5 с × 12 кадров
  expect(await pollFrames(page, async () => (await pyr()).sel, v => v === p0.index, { what: 'пирамида выделена', frames: 60 })).toBe(p0.index);
  await slid(page); // выезд боковой панели (11 кадров провинции)
  await clickAt(page, 749, 545); // emp — панель людей постройки ✅ эталон e40-explore
  await page.waitForTimeout(500);
  await installProbe(page);
  await holdAt(page, 687, 282, 450); // epm места 0 (680, 275) ✅ память эталона
  await page.waitForTimeout(1500);
  const m = await marks(page), F = m.upF - m.downF, left = p0.inside - (await pyr()).inside;
  info.annotations.push({ type: 'epm', description: `F = ${F}, вышло ${left}, по формуле ${m1bld(F)}` });
  expect(F).toBeGreaterThanOrEqual(3);
  expect(left).toBe(Math.min(p0.inside, m1bld(F)));
  expect(errors).toEqual([]);
});

test('Province Info: Trash и обучение — ▲ зажатием разгоняется по кадрам (cVOValueBox)', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 't40-edu-governor');
  await enter25(page);
  await page.keyboard.press('i'); await page.waitForTimeout(1200); // Province Info
  expect(await shell<boolean>(page, '!!s.prov.panels?.info')).toBe(true);
  await installProbe(page);
  const trash = () => shell<number[]>(page, 's.prov.panels.trash ?? []');
  // ▲ Trash строки j — (520, 281 + 29·j), 11 × 9 ✅ память эталона; предел — Stored строки: первая строка, где значение растёт
  let dt = 0, F = 0, m = await marks(page);
  for (let j = 0; j < 6 && dt === 0; j++) { // число: 6 строк с Trash (ресурсы 0…5)
    const t0 = (await trash()).reduce((a, b) => a + b, 0);
    await holdAt(page, 525, 285 + 29 * j, 300); // число: середина ▲
    m = await marks(page); F = m.upT - m.downT;
    dt = (await trash()).reduce((a, b) => a + b, 0) - t0;
  }
  info.annotations.push({ type: 'Trash', description: `F = ${F} кадров оболочки, Δ = ${dt}, по коду ${m2(F)}` });
  expect(F).toBeGreaterThan(5);
  expect(dt).toBe(m2(F));
  // обучение: ящик касты школы (EDU_CASTES = [0xf, 0x13, 0x14, 8, 0xe, 0x1a, 1, 6], строки (704, 282 + 29·i), ▲ (753, …))
  const edu = () => page.evaluate(() => [...((window as never as W).theo.game!.state.save.game.realm.provinces.items[25].eduQuota ?? [])] as number[]);
  const row = await page.evaluate(() => {
    const p = (window as never as W).theo.game!.state.save.game.realm.provinces.items[25];
    const k = p.buildings.find((b: any) => b.school && !b.underConstruction)!.school.educatedCaste;
    return [0xf, 0x13, 0x14, 8, 0xe, 0x1a, 1, 6].indexOf(k); // число: EDU_CASTES (FUN_08081310)
  });
  expect(row).toBeGreaterThanOrEqual(0);
  const e0 = await edu();
  await holdAt(page, 758, 286 + 29 * row, 400); // число: ▲ ящика строки (753, 282 + 0x1d·i) ✅ память эталона
  await page.waitForTimeout(500);
  m = await marks(page); F = m.upT - m.downT;
  const e1 = await edu(), k = e1.findIndex((v, i) => v !== (e0[i] ?? 0));
  const de = k < 0 ? 0 : e1[k]! - (e0[k] ?? 0);
  info.annotations.push({ type: 'обучение', description: `F = ${F}, квота +${de}, по коду ${m2(F)}` });
  expect(de).toBe(m2(F));
  expect(errors).toEqual([]);
});

test('бегунок окна лидеров TeamHandler тащится (13 командиров)', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 't40-team-commanders');
  await enter25(page);
  await page.keyboard.press('t'); await page.waitForTimeout(800); // TeamHandler
  expect(await shell<boolean>(page, '!!s.team')).toBe(true);
  await dragAt(page, 661, 172, [212, 332]); // бегунок окна лидеров (656, 167) — взят в y 5 (e40-team)
  const w = await shell<{ ldrThumb: number; ldrScroll: number }>(page, '({ ldrThumb: s.team.ldrThumb, ldrScroll: s.team.ldrScroll })');
  info.annotations.push({ type: 'лидеры', description: JSON.stringify(w) });
  expect(w).toEqual({ ldrThumb: 160, ldrScroll: 133 }); // число: ✅ память эталона e40-team (y 160 → 133)
  await info.attach('team-scrolled', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('бегунок списка отрядов cUnitReq тащится (7 отрядов у 25)', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'trade-seven');
  await clickAt(page, 422, 357); await page.waitForTimeout(500);
  expect(await shell<number>(page, 's.realmPanels.unitReq.units.length')).toBe(7); // число: 7 отрядов
  await dragAt(page, 506, 250, [270, 290]);
  expect(await shell<number>(page, 's.realmPanels.unitReq.scroll')).toBe(2); // число: ✅ эталон e40-unitreq (y 290 → 2)
  await info.attach('unitreq-scrolled', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
