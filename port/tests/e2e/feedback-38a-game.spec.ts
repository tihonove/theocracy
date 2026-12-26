// Этап 38, замечание человека 19 (stages/38-feedback-8/out/feedback-19.md) — вводом на /play.html (мышь, как играет человек):
// «не работает прокрутка в списке отрядов: выделено много, видно только 3; там есть бегунок, и в оригинале прокрутка работала».
// Новая партия → Prophecy → Ok → пробел (боковая панель) → рамка на всё окно карты (47 своих, 7 каст) → у оригинала первая группа
// после входа прокручена на 1 при бегунке у края (e38-slider sel); щелчок по дорожке и колесо — ничего (у оригинала тоже);
// бегунок тянется мышью: вправо до упора — видны последние 3 касты (значение 4), на середину — 2; щелчок по первому видимому
// значку снимает именно эту касту. Точки — как у эталона (stages/38-feedback-8/src/oracle/slider.txt). Крючок theo — только
// чтение. node-двойник — tests/feedback-38a.test.ts, кадры — tests/feedback-38a-frames.test.ts.
import { expect, test, type Page } from '@playwright/test';

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
/** Нажать в (x0, y0), протянуть через точки, отпустить — как человек мышью. */
async function dragAt(page: Page, path: [number, number][]) {
  const a = await pt(page, path[0]![0], path[0]![1]);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  for (const [x, y] of path.slice(1)) { const b = await pt(page, x, y); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.waitForTimeout(100); }
  await page.mouse.up(); await page.waitForTimeout(400);
}
const W = 'window';
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
/** Значение ползунка и x бегунка (theo.shell.prov.panels.menSlider). */
const scroll = (page: Page) => ev<{ value: number; thumb: number }>(page, `(() => { const s = (${W}).theo.shell.prov.panels?.menSlider; return { value: s?.value, thumb: s?.thumb }; })()`);
/** Касты выделенных (по возрастанию). */
const castes = (page: Page) => ev<number[]>(page, `(() => { const t = (${W}).theo, sel = new Set(t.shell.prov.selectedMen), l = t.game.state.save.game.realm.provinces.items[25].men[0];
  return [...new Set([...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])].filter(m => sel.has(m.index)).map(m => m.caste))].sort((a, b) => a - b); })()`);
const BAND: [number, number][] = [[2, 32], [200, 200], [450, 400], [636, 566]]; // число: рамка на всё окно карты (slider.txt)
const GRAB: [number, number] = [669, 201]; // число: бегунок у левого края ползунка (663 + 6, 197 + 4)

test('строка 19: список каст группы прокручивается бегунком (мышью), как у оригинала', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await page.waitForFunction(`!!(${W}).theo.shell.prov`, null, { timeout: 90_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press(' '); // боковая панель
  await page.waitForTimeout(1500);
  await dragAt(page, BAND);
  expect(await castes(page)).toEqual([1, 6, 10, 25, 26, 31, 34]); // число: 7 каст — видно 3
  expect(await scroll(page)).toEqual({ value: 1, thumb: 0 }); // как кадр sel эталона
  await page.locator('#screen').screenshot({ path: info.outputPath('sel.png') });
  await clickAt(page, 763, 201); // щелчок по дорожке справа — ничего (у cVOSlider нет Process)
  const w = await pt(page, 720, 240); await page.mouse.move(w.x, w.y); await page.mouse.wheel(0, 300); await page.waitForTimeout(300); // колесо — ничего
  await page.evaluate(() => window.scrollTo(0, 0)); // этап 102: плиты под кадром выше прежних строк — колесо уводит страницу на все 300 пикс., кадр возвращаем
  expect(await scroll(page)).toEqual({ value: 1, thumb: 0 });
  await dragAt(page, [GRAB, [720, 201], [790, 201]]); // бегунок вправо до упора
  expect(await scroll(page)).toEqual({ value: 4, thumb: 104 }); // как кадр right-end
  await page.locator('#screen').screenshot({ path: info.outputPath('right-end.png') });
  await dragAt(page, [[773, 201], [700, 201], [600, 201]]); // влево до упора
  expect(await scroll(page)).toEqual({ value: 0, thumb: 0 }); // left-end
  await dragAt(page, [GRAB, [700, 201], [730, 201]]); // на середину
  expect(await scroll(page)).toEqual({ value: 2, thumb: 61 }); // mid
  await page.locator('#screen').screenshot({ path: info.outputPath('mid.png') });
  await clickAt(page, 677, 235); // первый видимый значок при значении 2 — третья каста (10): снять её
  expect(await castes(page)).toEqual([1, 6, 25, 26, 31, 34]); // число: касты после снятия
  expect(await scroll(page)).toEqual({ value: 2, thumb: 61 }); // 2 ≤ 6 − 3 — как было
  expect(errors).toEqual([]);
});
