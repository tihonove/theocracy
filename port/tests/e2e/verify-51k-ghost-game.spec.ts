// Этап 51, кусок К, критерий 14 — вводом на /play.html (мышь и клавиши, как играет человек, классический режим 800×600):
// новая партия Prophecy → Ok (провинция 25) → b (панель построек) → кнопка Store1 → курсор над картой: призрак Store1 под
// курсором = кадру эталона (k_ghost.py: 01-store-ok — годное место, 03-store-bad — негодное, палитра 0x10); кнопка Farm1 →
// негодное место = кадру 05-farm-bad. Сравниваются пиксели картинки призрака (её прямоугольник на экране по клетке из крючка
// theo, без курсора). node-двойник — tests/verify-51k-ghost.test.ts. Крючок theo — только чтение.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { decodePng } from '../../../stages/2-resources/out/loaders/src/node/pngread.ts';

const DIR = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '51-verify-tails-2/k/ghost');
const STORE1 = [671, 148] as const, FARM1 = [721, 58] as const; // число: кнопки панели построек (k_ghost.py)
const STEPS = [ // число: точки курсора шагов k_ghost.py
  { png: '01-store-ok.png', button: STORE1, at: [240, 460] },
  { png: '03-store-bad.png', button: null, at: [400, 300] },
  { png: '05-farm-bad.png', button: FARM1, at: [400, 300] },
] as const;

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(250);
}
async function moveTo(page: Page, x: number, y: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y, { steps: 4 }); await page.waitForTimeout(400);
}
const screen = (page: Page) => page.locator('#state');
type G = { type: number; x: number; y: number; ok: boolean } | null;
type T = { theo: { shell: { prov: { panels: { placing: number | null } | null } | null; pointer: { x: number; y: number } }; provinceScreen: () => { ghost?: G } | null } };
const ghost = (page: Page) => page.evaluate(() => {
  const t = (window as never as T).theo;
  return { placing: t.shell.prov?.panels?.placing ?? null, ghost: t.provinceScreen()?.ghost ?? null };
});

/** Доля совпавших пикселей (565) в прямоугольнике вокруг курсора эталона — область призрака (курсор 32×32 у точки и фигуры людей не в счёт). */
async function match(page: Page, png: string, at: readonly [number, number]): Promise<{ eq: number; n: number }> {
  const R = { x: Math.max(0, at[0] - 150), y: Math.max(30, at[1] - 120), w: 300, h: 200 }; // число: окрестность курсора, окно с y = 30
  const px = await page.evaluate(([x, y, w, h]) => {
    const c = document.querySelector('#screen') as HTMLCanvasElement;
    return Array.from(c.getContext('2d')!.getImageData(x, y, w, h).data);
  }, [R.x, R.y, R.w, R.h] as const);
  const ref = decodePng(new Uint8Array(readFileSync(join(DIR, png))));
  // люди: поза стояния идёт по настоящему времени — фигура с оружием 64×80 над клеткой маской (как verify-51k-ghost.test.ts)
  const figs = await page.evaluate(() => {
    type Mn = { x: number; y: number };
    const t = window as never as { theo: { shell: { prov: { view: Mn } }; game: { state: { save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: Mn; members: Mn[] }[]; singles: Mn[] } | null)[] }[] } } } } } } } };
    const v = t.theo.shell.prov.view, p = t.theo.game.state.save.game.realm.provinces.items[25]; // число: провинция игрока
    return p.men.flatMap(l => l ? [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])] : [])
      .map(m => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x - 32, y: 10 * m.y - v.y + 30 - 58, w: 64, h: 80 })); // число: клетка 32×10, фигура
  });
  const q = (r: number, g: number, b: number) => (Math.round(r * 31 / 255) << 11) | (Math.round(g * 63 / 255) << 5) | Math.round(b * 31 / 255); // число: → 565
  let eq = 0, n = 0;
  for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) {
    const X = R.x + x, Y = R.y + y;
    if (X >= at[0] - 4 && X < at[0] + 36 && Y >= at[1] - 4 && Y < at[1] + 36) continue; // число: курсор
    if (X >= 640 || Y >= 576) continue; // число: окно карты 640 (панель), нижняя полоса
    if (figs.some(m => X >= m.x && Y >= m.y && X < m.x + m.w && Y < m.y + m.h)) continue;
    const i = (y * R.w + x) * 4, j = (Y * ref.width + X) * 4; // число: RGBA
    n++; if (q(px[i], px[i + 1], px[i + 2]) === q(ref.rgba[j], ref.rgba[j + 1], ref.rgba[j + 2])) eq++;
  }
  return { eq, n };
}

test.skip(!existsSync(join(DIR, 'index.json')), 'нет кадров эталона k_ghost.py');

test('кр. 14: Store1 и Farm1 в руке — призрак под курсором = кадрам эталона', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForFunction(() => !!(window as never as T).theo.shell.prov, null, { timeout: 90_000 });
  await moveTo(page, 700, 590);
  await page.keyboard.press('b');
  await page.waitForTimeout(800);
  for (const st of STEPS) {
    if (st.button) await clickAt(page, st.button[0], st.button[1]);
    await moveTo(page, st.at[0], st.at[1]);
    const g = await ghost(page);
    expect(g.ghost, `${st.png}: призрак под курсором`).not.toBeNull();
    const m = await match(page, st.png, st.at);
    console.log(`${st.png}: ${m.eq}/${m.n}`);
    await info.attach(st.png, { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    expect(m.eq / m.n, `${st.png}: ${m.eq}/${m.n}`).toBeGreaterThan(0.99); // число: доля (без фигур людей)
  }
  expect(errors).toEqual([]);
});
