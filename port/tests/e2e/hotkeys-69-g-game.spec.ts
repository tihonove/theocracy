// Этап 69, замечание 36 (stages/69-hotkeys/out/research-g.md): клавиши g / u на странице игры — классика и веб-режим.
// Лаборатория built/g69-singles (герой 768 + 4 бойца-одиночки в наборе 1, герой — в наборе 2) → .tsg → /play.html → Load → вход
// в 25 → пробел (панель) → 1 → g: бойцы в отряде героя (по партии theo.game) → 2 → u: отряд распущен. Клавиши — настоящие
// события клавиатуры страницы (page.keyboard: KeyboardEvent → eKeyCode, main.ts).
// Свой конфиг: playwright.hk69.config.ts (дев-сервер на E2E_PORT, по умолчанию 5188).
import { expect as expect0, test, type Page } from '@playwright/test';
import { entered, fillShown, ready } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HERO = 768; // число: Spearman_Hero init.dat (states/built/group-g.ts)
type Theo = { theo: { shell: { prov: { selectedMen: number[]; panels?: { side: { open: boolean } } } | null };
  game: { state: { save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: { index: number }; members: { index: number }[] }[] } | null)[] }[] } } } } } } } };

const frameW = (page: Page): Promise<number> => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function clickPic(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!, w = await frameW(page), cx = (w - 800) / 2; // число: картинка 800
  const p = { x: b.x + (x + cx + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  await page.mouse.down({ button }); await page.mouse.up({ button }); await page.waitForTimeout(200);
}
/** Подчинённые героя в партии (25, племя 0). */
const squad = (page: Page): Promise<number[]> => page.evaluate(h => {
  const l = (window as never as Theo).theo.game!.state.save.game.realm.provinces.items[25]!.men[0]!; // число: провинция, племя
  return (l.groups.find(g => g.leader.index === h)?.members ?? []).map(m => m.index).sort((a, b) => a - b);
}, HERO);
/** Выделение дошло до партии: «труба» разобрана кадром провинции (manSelect), панель показывает новых выделенных
 *  (AppSession: труба пуста, selShown = null) — как у оригинала, клавиша кнопки в том же кадре, что цифра, нажала бы кнопку старой панели. */
const selDone = (page: Page) => expect.poll(() => page.evaluate(() => { const t = (window as never as { theo: { selShown: unknown; pipe: unknown[] } }).theo; return t.selShown === null && !t.pipe.length; })).toBe(true);
const prov = (page: Page) => page.evaluate(() => { const p = (window as never as Theo).theo.shell.prov!; return { sel: [...p.selectedMen].sort((a, b) => a - b), open: !!p.panels?.side.open }; });

let tsg = '';
test.beforeAll(async ({ browser }, info) => {
  const page = await browser.newPage();
  await page.goto(`/?view=play&state=built/g69-singles&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/g69-singles', { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  tsg = info.outputPath('g69-singles.tsg');
  await dl.saveAs(tsg);
  await page.close();
});

for (const mode of ['classic', 'web'] as const) {
  test(`${mode}: 1 → g — отряд собран; 2 → u — распущен`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`/play.html?mute&${mode}`);
    await ready(page, 'menu');
    await fillShown(page);
    await page.locator('#open-tsg').setInputFiles(tsg);
    await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
    await clickPic(page, 43, 291); // число: Load
    await clickPic(page, 400, 156); // число: слот 1
    await ready(page, 'realm', 30_000);
    await clickPic(page, 421, 352, 'right'); // число: своя 25 на карте Realm — вход
    await ready(page, 'game', 90_000);
    await entered(page, 25); // число: провинция 25
    expect(await squad(page)).toEqual([]);
    if (!(await prov(page)).open) await page.keyboard.press('Space'); // панель после входа скрыта — показать
    await expect.poll(async () => (await prov(page)).open).toBe(true);
    await page.keyboard.press('1');
    await expect.poll(async () => (await prov(page)).sel.length).toBe(5); // число: герой + 4 бойца
    await selDone(page);
    const men = (await prov(page)).sel.filter(i => i !== HERO);
    await page.keyboard.press('g');
    await expect.poll(() => squad(page)).toEqual(men);
    await page.keyboard.press('2');
    await expect.poll(async () => (await prov(page)).sel).toEqual([HERO]);
    await selDone(page);
    await page.keyboard.press('u');
    await expect.poll(() => squad(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}
