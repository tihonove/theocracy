// Этап 69, «остальные клавиши, пачка 1» (stages/69-hotkeys/out/hotkeys.md): на странице игры, классика и веб-режим —
// настоящие события клавиатуры страницы (page.keyboard: KeyboardEvent → eKeyCode, main.ts).
//   g69-singles: панель после входа скрыта — 1 → g: отряд собран, панель так и скрыта (клавиши кнопок скрытой панели);
//   hk69-formation: 1 → F9…F12 — строй героя 0…3, «=» — поворот (F11 / F12 браузеру не уходят — preventDefault);
//   hk69-tab: 1 → Tab — камера едет к следующему выделенному (счётчик −1 → 0: первый выделенный), f — к среднему выделенных.
// Свой конфиг: playwright.hk69k.config.ts (дев-сервер на E2E_PORT, по умолчанию 5190).
import { expect as expect0, test, type Page } from '@playwright/test';
import { entered, fillShown, ready } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HERO = 768; // число: Spearman_Hero init.dat (states/built/group-g.ts, team.ts)
type Men = { index: number; unk1bc: number; unk1bd: number; x: number; y: number };
type Theo = { theo: { shell: { prov: { selectedMen: number[]; tabIdx?: number; view: { x: number; y: number }; panels?: { side: { open: boolean } } } | null };
  game: { state: { save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: Men; members: Men[] }[] } | null)[] }[] } } } } } } } };

const frameW = (page: Page): Promise<number> => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function clickPic(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!, w = await frameW(page), cx = (w - 800) / 2; // число: картинка 800
  const p = { x: b.x + (x + cx + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  await page.mouse.down({ button }); await page.mouse.up({ button }); await page.waitForTimeout(200);
}
/** Подчинённые героя и его строй (25, племя 0). */
const hero = (page: Page) => page.evaluate(h => {
  const l = (window as never as Theo).theo.game!.state.save.game.realm.provinces.items[25]!.men[0]!; // число: провинция, племя
  const g = l.groups.find(x => x.leader.index === h);
  return { squad: (g?.members ?? []).map(m => m.index).sort((a, b) => a - b), grid: g?.leader.unk1bc ?? -1, turn: g?.leader.unk1bd ?? -1 };
}, HERO);
/** Выделение дошло до партии: «труба» разобрана кадром провинции (manSelect), панель показывает новых выделенных
 *  (AppSession: труба пуста, selShown = null) — как у оригинала, клавиша кнопки в том же кадре, что цифра, нажала бы кнопку старой панели. */
const selDone = (page: Page) => expect.poll(() => page.evaluate(() => { const t = (window as never as { theo: { selShown: unknown; pipe: unknown[] } }).theo; return t.selShown === null && !t.pipe.length; })).toBe(true);
const prov = (page: Page) => page.evaluate(() => {
  const p = (window as never as Theo).theo.shell.prov!;
  return { sel: [...p.selectedMen].sort((a, b) => a - b), open: !!p.panels?.side.open, tab: p.tabIdx ?? -1, view: { ...p.view } };
});

const STATES = ['g69-singles', 'hk69-formation', 'hk69-tab'] as const;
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
  test(`${mode}: панель скрыта — 1 → g: отряд собран, панель не показалась`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    await enter(page, mode, 'g69-singles', errors);
    expect((await prov(page)).open).toBe(false);
    await page.keyboard.press('1');
    await expect.poll(async () => (await prov(page)).sel.length).toBe(5); // число: герой + 4 бойца
    await selDone(page);
    const men = (await prov(page)).sel.filter(i => i !== HERO);
    await page.keyboard.press('g');
    await expect.poll(async () => (await hero(page)).squad).toEqual(men);
    expect((await prov(page)).open).toBe(false);
    expect(errors).toEqual([]);
  });

  test(`${mode}: 1 → F9…F12 — строй героя 0…3, «=» — поворот`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    await enter(page, mode, 'hk69-formation', errors);
    await page.keyboard.press('1');
    await expect.poll(async () => (await prov(page)).sel).toEqual([HERO]);
    await selDone(page);
    for (const [k, g] of [['F12', 3], ['F10', 1], ['F11', 2], ['F9', 0]] as const) { // число: F9…F12 → строй 0…3
      await page.keyboard.press(k);
      await expect.poll(async () => (await hero(page)).grid, k).toBe(g);
    }
    const t0 = (await hero(page)).turn;
    await page.keyboard.press('Equal');
    await expect.poll(async () => (await hero(page)).turn).not.toBe(t0);
    await page.keyboard.press('Minus');
    await expect.poll(async () => (await hero(page)).turn).toBe(t0);
    expect(errors).toEqual([]);
  });

  test(`${mode}: 1 → Tab — камера к следующему выделенному; f — к среднему выделенных`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    await enter(page, mode, 'hk69-tab', errors);
    await page.keyboard.press('1');
    await expect.poll(async () => (await prov(page)).sel.length).toBe(4); // число: четверо
    await selDone(page);
    const v0 = (await prov(page)).view;
    await page.keyboard.press('Tab');
    await expect.poll(async () => (await prov(page)).tab).toBe(0); // счётчик после 1 (Add) — −1, первый Tab — 0 ✅ x69_oracle.py
    await expect.poll(async () => { const v = (await prov(page)).view; return v.x !== v0.x || v.y !== v0.y; }).toBe(true);
    await page.waitForTimeout(1500); // число: мс — прокрутка затухает (скорость /2 за кадр)
    const v1 = (await prov(page)).view;
    await page.keyboard.press('f');
    await expect.poll(async () => { const v = (await prov(page)).view; return v.x !== v1.x || v.y !== v1.y; }).toBe(true);
    expect(errors).toEqual([]);
  });
}
