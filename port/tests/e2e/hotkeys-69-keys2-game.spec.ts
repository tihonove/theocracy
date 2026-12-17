// Этап 69, «остальные клавиши, пачка 2» (stages/69-hotkeys/out/hotkeys.md): на странице игры, классика и веб-режим —
// настоящие события клавиатуры страницы (page.keyboard: KeyboardEvent → eKeyCode, main.ts).
//   hk69-spread: 1 → x — шестеро копейщиков расходятся («труба» 0x13, FUN_081c2b90);
//   hk69-pause: Backspace — окно паузы (cPausePanel): кадры партии стоят, страница не уходит «назад»; Backspace — закрыть.
// Свой конфиг: playwright.hk69x.config.ts (дев-сервер на E2E_PORT, по умолчанию 5191).
import { expect as expect0, test, type Page } from '@playwright/test';
import { entered, fillShown, ready } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
type Men = { index: number; x: number; y: number };
type Theo = { theo: { shell: { prov: { selectedMen: number[] } | null; windows?: { pause?: boolean } };
  game: { state: { screen: { frames?: number }; save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: Men; members: Men[] }[]; singles: Men[] } | null)[] }[] } } } } } } } };

const frameW = (page: Page): Promise<number> => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function clickPic(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!, w = await frameW(page), cx = (w - 800) / 2; // число: картинка 800
  const p = { x: b.x + (x + cx + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  await page.mouse.down({ button }); await page.mouse.up({ button }); await page.waitForTimeout(200);
}
/** Выделенные и их клетки (25, племя 0). */
const sel = (page: Page) => page.evaluate(() => {
  const t = (window as never as Theo).theo, l = t.game.state.save.game.realm.provinces.items[25]!.men[0]!; // число: провинция, племя
  const all = [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])];
  return [...t.shell.prov!.selectedMen].sort((a, b) => a - b).map(i => { const m = all.find(x => x.index === i)!; return { i, x: m.x, y: m.y }; });
});
const selDone = (page: Page) => expect.poll(() => page.evaluate(() => { const t = (window as never as { theo: { selShown: unknown; pipe: unknown[] } }).theo; return t.selShown === null && !t.pipe.length; })).toBe(true);
const paused = (page: Page) => page.evaluate(() => !!(window as never as Theo).theo.shell.windows?.pause);
const frames = (page: Page) => page.evaluate(() => (window as never as Theo).theo.game.state.screen.frames ?? -1);

const STATES = ['hk69-spread', 'hk69-pause'] as const;
const tsg: Record<string, string> = {};
test.beforeAll(async ({ browser }, info) => {
  const page = await browser.newPage();
  for (const id of STATES) {
    await page.goto(`/?view=play&state=built/${id}&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText(`открыто: built/${id}`, { timeout: 120_000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    tsg[id] = info.outputPath(`${id}.tsg`);
    await dl.saveAs(tsg[id]!);
  }
  await page.close();
});

/** /play.html → Load слота 1 (файл состояния) → вход в 25. */
async function enter(page: Page, mode: 'classic' | 'web', id: string, errors: string[]) {
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`/play.html?mute&${mode}`);
  await ready(page, 'menu');
  await fillShown(page);
  await page.locator('#open-tsg').setInputFiles(tsg[id]!);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickPic(page, 43, 291); // число: Load
  await clickPic(page, 400, 156); // число: слот 1
  await ready(page, 'realm', 30_000);
  await clickPic(page, 421, 352, 'right'); // число: своя 25 на карте Realm — вход
  await ready(page, 'game', 90_000);
  await entered(page, 25); // число: провинция 25
}

for (const mode of ['classic', 'web'] as const) {
  test(`${mode}: 1 → x — шестеро копейщиков расходятся`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    await enter(page, mode, 'hk69-spread', errors);
    await page.keyboard.press('1');
    await expect.poll(async () => (await sel(page)).length).toBe(6); // число: шестеро
    await selDone(page);
    const before = await sel(page);
    await page.keyboard.press('x');
    await expect.poll(async () => (await sel(page)).filter((m, k) => m.x !== before[k]!.x || m.y !== before[k]!.y).length, { timeout: 30_000 })
      .toBeGreaterThanOrEqual(5); // число: сошли с места почти все (клетка цели может быть занята)
    expect(errors).toEqual([]);
  });

  test(`${mode}: Backspace — окно паузы, партия стоит; Backspace — дальше`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    await enter(page, mode, 'hk69-pause', errors);
    const url = page.url();
    await page.keyboard.press('Backspace');
    await expect.poll(() => paused(page)).toBe(true);
    const f0 = await frames(page);
    await page.waitForTimeout(1500); // число: мс — ~18 кадров провинции
    expect(await frames(page)).toBe(f0);
    expect(page.url()).toBe(url); // браузер «назад» не ушёл
    await page.keyboard.press('Backspace');
    await expect.poll(() => paused(page)).toBe(false);
    await expect.poll(() => frames(page)).toBeGreaterThan(f0);
    expect(errors).toEqual([]);
  });
}
