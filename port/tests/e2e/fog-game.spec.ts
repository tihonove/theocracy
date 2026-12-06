// Туман войны, видимость врагов, флажки в лесу (этап 33, замечания человека 2, 9, 10): /play.html только мышью и клавишами.
// arrived.tsg этапа 29 (отряд игрока у входа 32, война с Axocopan; work/29-feedback-2/repro/) — в слот 10 через хранилище
// страницы (как probe-enter этапа 29) → Load → правый клик по 32 → F2 → стрелка вверх → рамка вокруг своих → правый клик
// вправо → туман идёт со своими (сменилось много пикселей земли), враги в тумане не рисуются (ни одного квадрата цвета
// Axocopan) → рамка, правый клик в лесок (62, 200) → F1 → свои в лесу — флажки (ресурс flag.spn в деле, видимость 1).
// Шаги и точки — как у эталона (stages/33-feedback-3/src/oracle-fog.txt, oracle-forest.txt).
//   E2E_PORT=5330 npx playwright test --project=dev tests/e2e/fog-game.spec.ts
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { entered, settled, untilFrames } from './helpers/wait.ts';

const ARRIVED = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '29-feedback-2/repro/arrived.tsg');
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
type Theo = { theo: { shell: { prov: { viewId: number; selectedMen: number[] } | null } } };
const prov = (page: Page) => page.evaluate(() => (window as never as Theo).theo.shell.prov);
/** Пиксели окна карты (0…640 × 30…576) холста: RGB. */
const mapPixels = (page: Page) => page.evaluate(() => {
  const c = document.getElementById('screen') as HTMLCanvasElement;
  return Array.from(c.getContext('2d')!.getImageData(0, 30, 640, 546).data); // число: окно карты при открытой панели
});
const AXO = [0x4b, 0x17, 0x53]; // число: FAR_COLORS[1] — квадрат Axocopan дальнего вида (0x85a1fd8 + 3)
const axoCount = (px: number[]) => { let n = 0; for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - AXO[0]) < 12 && Math.abs(px[i + 1] - AXO[1]) < 12 && Math.abs(px[i + 2] - AXO[2]) < 12) n++; return n; }; // число: допуск 565

test.skip(!existsSync(ARRIVED), `нет ${ARRIVED} (этап 29: stages/29-feedback-2/src/repro.mjs)`);

test('play.html: туман идёт со своими, враги в тумане не видны, в лесу — флажки', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  const b64 = readFileSync(ARRIVED).toString('base64');
  await page.evaluate(async b => {
    const u = Uint8Array.from(atob(b), c => c.charCodeAt(0));
    await (window as never as { theo: { saves: { putMany(x: [string, Uint8Array][]): Promise<void> } } }).theo.saves.putMany([['save/save09.tsg', u]]);
  }, b64);
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await page.waitForTimeout(800);
  await clickAt(page, 400, 156 + 31 * 9); // число: слот 10
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await settled(page); // этап 54: партия из слота загружена
  await page.waitForTimeout(1000);
  await clickAt(page, 450, 379, 'right'); // число: крест 32 (450, 356) + 23 — вход
  await entered(page, 32); // этап 54: ядро в провинции 32 и у оболочки её вид (было: только shell.prov)
  await untilFrames(page, 12); // прежние 1000 мс
  // дальний вид у своих
  const c = await pt(page, 200, 300); await page.mouse.move(c.x, c.y);
  await page.keyboard.press('F2'); await page.waitForTimeout(800);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp');
  const p = await pt(page, 300, 150); await page.mouse.move(p.x, p.y); await page.waitForTimeout(500);
  expect((await prov(page))!.viewId).toBe(1); // число: дальний вид
  const before = await mapPixels(page);
  expect(axoCount(before)).toBe(0); // №9: армия Axocopan (91) — вся в тумане, у эталона (far0) — ни одного квадрата
  // №2: рамка, правый клик вправо (266, 263), 10 с
  await dragAt(page, 20, 240, 80, 290); // число: рамка своих (oracle-fog.txt)
  await expect.poll(async () => (await prov(page))!.selectedMen.length).toBe(24); // число: 24 бойца
  await clickAt(page, 266, 263, 'right'); // число: точка приказа (oracle-fog.txt)
  await page.waitForTimeout(10_000);
  const p2 = await pt(page, 300, 150); await page.mouse.move(p2.x, p2.y); await page.waitForTimeout(300);
  const after = await mapPixels(page);
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) if (Math.abs(before[i] - after[i]) + Math.abs(before[i + 1] - after[i + 1]) + Math.abs(before[i + 2] - after[i + 2]) > 30) changed++; // число: заметная разница
  expect(changed).toBeGreaterThan(8000); // число: круг видимости сдвинулся: после правки ~19 000 пикс. за 10 с, до правки (туман стоял, двигались квадраты людей) — ~3 500 за 15 с (снимки repro-fog этапа 33)
  expect(axoCount(after)).toBe(0); // враги ещё далеко — в тумане, не рисуются
  // №10: в лесок (62, 200), ближний вид — свои флажками
  await clickAt(page, 62, 200, 'right'); // число: лесок дальнего вида (oracle-forest.txt)
  await page.waitForTimeout(12_000);
  const q = await pt(page, 62, 205); await page.mouse.move(q.x, q.y);
  await page.keyboard.press('F1'); await page.waitForTimeout(1000);
  expect((await prov(page))!.viewId).toBe(0); // ближний вид
  // флажки: видимость и «в лесу» — тем же кодом вида, что рисует кадр (модуль страницы с дев-сервера)
  const flagsNow = () => page.evaluate(async () => {
    const url: string = '/src/view/province/index.ts'; // модуль вида с дев-сервера — тот же экземпляр, что рисует страница
    const v = await import(/* @vite-ignore */ url) as typeof import('../../src/view/province/index.ts');
    const app = (window as never as { theo: { res: never; provinceScreen(): never; game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: unknown; members: unknown[] }[]; singles: unknown[] }[] }[] } } } } } } } }).theo;
    const sc = app.provinceScreen(), pe = v.screenPeople(app.res, sc)!;
    const p = app.game.state.save.game.realm.provinces.items[32]; // число: провинция 32
    const men = p.men[0].groups.flatMap(g => [g.leader, ...g.members]).concat(p.men[0].singles) as never[]; // число: племя игрока 0
    const inForest = men.filter(m => pe.forest!(m));
    return { forest: inForest.length, hidden: inForest.filter(m => pe.sight!(m) === v.SIGHT_HIDDEN).length };
  });
  // темп страницы на слабой машине плавает — ждём, пока отряд дойдёт (до 60 с)
  await expect.poll(async () => (await flagsNow()).forest, { timeout: 60_000 }).toBeGreaterThanOrEqual(10); // число: свои в леске
  await expect.poll(async () => (await flagsNow()).hidden, { timeout: 10_000 }).toBeGreaterThan(0); // засада: hideTime ≠ 0 — полупрозрачный флажок (vslot47)
  await page.locator('#screen').screenshot({ path: join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '33-feedback-3/e2e-fog-forest.png') });
  expect(errors).toEqual([]);
});
