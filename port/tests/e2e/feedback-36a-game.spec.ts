// Этап 36, строка 15 «не всегда кликается строящееся здание — оно не становится выбранным в боковом меню»
// (stages/36-feedback-6/out/feedback-a.md): /play.html только мышью и клавишами, ход — как у эталона (src/oracle_bld.py).
// Крючок theo — только чтение.
// 1) Новая партия Prophecy → провинция 25; Building Panel → Lumberyard → щелчок (320, 500): стройка поставлена, сетка
//    построек сменилась панелью людей (✅ кадр placed эталона).
// 2) Щелчок по стройке — сразу, пока картинка стройки грузится, — выбрана, в боковой панели её панель (Under Construction).
// 3) Щелчок по своему рабу → панель людей; снова по стройке → снова её панель (✅ site-2).
// 4) Щелчки по клеткам следа и его краям — выбирают; мимо — выбор и панель остаются (✅ ground).
// 5) F2 (дальний вид): щелчок по стройке — выбрана.
import { expect, test, type Page } from '@playwright/test';

const W = 'window';
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const WIN_Y = 30; // число: окно карты провинции — с y = 30
const GROUND = { x: 343, y: 362 }; // число: земля без построек (мир (3892, 2310) — у эталона в сетке «мимо»)
const TEMPLE_AT = { x: 579, y: 122 }; // число: клетка (43, 69) храма с камеры старта

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(80);
  await page.mouse.down({ button }); await page.waitForTimeout(60);
  await page.mouse.up({ button }); await page.waitForTimeout(120);
}
const screen = (page: Page) => page.locator('#state');
const prov = (page: Page) => ev<{ view: { x: number; y: number }; viewId: number; sel: number | null; men: number[]; child: string }>(page,
  `(() => { const c = (${W}).theo.shell.prov; return { view: c.view, viewId: c.viewId, sel: c.selectedBuilding, men: c.selectedMen, child: c.panels.side.child }; })()`);

test('play.html: стройка выбирается щелчком по клеткам следа и показывает свою панель — и сразу после постановки, и повторно', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov`), { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(800);

  // 1) постановка мышью
  const n0 = await ev<number>(page, `(${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.length`);
  await clickAt(page, 371, 13); // Building Panel
  await expect.poll(async () => (await prov(page)).child).toBe('build');
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov.slide?.anim`)).toBe(false); // выезд боковой панели кончился
  await page.waitForTimeout(500);
  await clickAt(page, 672, 58); // Lumberyard
  await expect.poll(() => ev(page, `(${W}).theo.shell.prov.panels.placing`)).toBe(17); // число: тип Hut (Lumberyard) — в руке
  const g = await pt(page, 320, 500);
  await page.mouse.move(g.x, g.y); await page.waitForTimeout(300); // призрак над местом
  await clickAt(page, 320, 500); // поставить
  await expect.poll(() => ev<number>(page, `(${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.length`), { timeout: 10_000 }).toBe(n0 + 1); // команда build — в ближайшем такте
  // 2) сразу — щелчок по стройке (клетка (40, 81) следа)
  const site = await ev<{ index: number; x: number; y: number; w: number; h: number; uc: number }>(page,
    `(() => { const b = (${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.at(-1); return { index: b.index, x: b.x, y: b.y, w: b.w, h: b.h, uc: b.underConstruction }; })()`);
  expect(site).toMatchObject({ x: 40, y: 80, w: 2, h: 2, uc: 1 }); // число: как у эталона (oracle_bld: placed)
  let s = await prov(page);
  expect(s.child).toBe('men'); // сетка построек → панель людей (0x2c, ✅ placed)
  const v = s.view;
  const at = (cx: number, cy: number) => ({ x: cx * 96 - (cy & 1 ? 48 : 0) + 48 - v.x, y: cy * 30 - v.y + WIN_Y }); // число: центр клетки карты ближнего вида
  const c1 = at(site.x, site.y + 1);
  await clickAt(page, c1.x, c1.y);
  s = await prov(page);
  expect(s).toMatchObject({ sel: site.index, child: 'bld' });
  { const o = await pt(page, 330, 560); await page.mouse.move(o.x, o.y); } // курсор с карты — как у эталона (не к краю: край прокручивает)
  await page.locator('#screen').screenshot({ path: info.outputPath('1-site.png') });

  // 3) раб → снова стройка
  // свой человек на экране (живой, вне построек; время идёт — место берём сейчас), подальше от стройки: по телу (12 пикс. выше ног)
  const cands = await ev<{ x: number; y: number }[]>(page, `(() => { const t = (${W}).theo, c = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[25];
    const all = l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
    const out = [];
    for (const m of all(p.men[0])) { if (m.building !== 0 || m.cur[0] <= 0 || m.x === 0xffff) continue;
      const x = m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - c.view.x, y = m.y * 10 - c.view.y + ${WIN_Y} - 12;
      if (x > 20 && x < 600 && y > 60 && y < 540 && Math.abs(x - ${c1.x}) > 80) out.push({ x, y }); }
    return out.slice(0, 12); })()`);
  for (const m of cands) { // идущий сдвинут на полклетки — берём первого, кто выделился щелчком
    await clickAt(page, m.x, m.y);
    if ((await prov(page)).men.length) break;
  }
  expect((await prov(page)).view).toEqual(v); // камера не сдвинулась
  s = await prov(page);
  expect(s.men.length).toBe(1);
  expect(s.child).toBe('men');
  await clickAt(page, c1.x, c1.y);
  s = await prov(page);
  expect(s).toMatchObject({ sel: site.index, child: 'bld', men: [] });
  await page.locator('#screen').screenshot({ path: info.outputPath('2-site-again.png') });

  // 4) все клетки следа 2 × 2 и точки у края ромба — выбирают; мимо — выбор остаётся
  for (const [cx, cy] of [[40, 80], [40, 81], [41, 81], [40, 82]] as const) { // число: клетки следа лесопилки (40, 80), маска 2 × 2
    await clickAt(page, TEMPLE_AT.x, TEMPLE_AT.y);
    expect((await prov(page)).sel).not.toBe(site.index);
    const c = at(cx, cy);
    for (const [dx, dy] of [[0, 0], [-40, 0], [40, 0], [0, -24], [0, 24]] as const) { // число: центр и точки у краёв ромба 96 × 60
      await clickAt(page, TEMPLE_AT.x, TEMPLE_AT.y);
      await clickAt(page, c.x + dx, c.y + dy);
      expect.soft((await prov(page)).sel, `клетка (${cx}, ${cy}) + (${dx}, ${dy})`).toBe(site.index);
    }
  }
  await clickAt(page, GROUND.x, GROUND.y);
  s = await prov(page);
  expect(s).toMatchObject({ sel: site.index, child: 'bld' }); // ✅ сетка эталона: щелчок мимо выбор не снимает

  // 5) дальний вид
  await page.mouse.move((await pt(page, 300, 300)).x, (await pt(page, 300, 300)).y);
  await page.keyboard.press('F2');
  await expect.poll(async () => (await prov(page)).viewId).toBe(1);
  await clickAt(page, TEMPLE_AT.x, TEMPLE_AT.y); // в дальнем виде тут не храм — просто земля или другое
  const fv = (await prov(page)).view;
  const nx = site.x * 96 - ((site.y + 1) & 1 ? 48 : 0) + 48; // число: центр клетки (40, 81) в мире ближнего
  const fx = Math.trunc((nx * 18) / 96) - fv.x, fy = Math.trunc((((site.y + 1) * 30) * 12) / 60) - fv.y + WIN_Y; // число: центр клетки (40, 81) в мире дальнего (× 18/96, × 12/60)
  await clickAt(page, fx, fy);
  expect((await prov(page)).sel).toBe(site.index);
  await page.locator('#screen').screenshot({ path: info.outputPath('3-far.png') });
  expect(errors).toEqual([]);
});

// Кусок В (попутно к строке 15): правая кнопка в ближнем виде — постройка по клетке следа (FUN_081e0510, событие 2:
// FUN_0813bde0 по клетке карты под точкой, как у левой и в дальнем виде) 📖. До правки — пиксель картинки стадии: сразу после
// постановки (картинка грузится) правый щелчок рабом по стройке давал «идти». Проверка: раб назначен на стройку (workBuilding,
// FUN_081c0d60 → AssignMan) и идёт к ней.
test('play.html: правый щелчок выделенным рабом по только что поставленной стройке — раб идёт строить', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov`), { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(800);
  const n0 = await ev<number>(page, `(${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.length`);
  await clickAt(page, 371, 13); // Building Panel
  await expect.poll(async () => (await prov(page)).child).toBe('build');
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov.slide?.anim`)).toBe(false);
  await page.waitForTimeout(500);
  await clickAt(page, 672, 58); // Lumberyard
  await expect.poll(() => ev(page, `(${W}).theo.shell.prov.panels.placing`)).toBe(17); // число: тип Hut (Lumberyard)
  const g = await pt(page, 320, 500);
  await page.mouse.move(g.x, g.y); await page.waitForTimeout(300);
  await clickAt(page, 320, 500); // поставить
  await expect.poll(() => ev<number>(page, `(${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.length`), { timeout: 10_000 }).toBe(n0 + 1);
  const site = await ev<{ index: number; x: number; y: number }>(page,
    `(() => { const b = (${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.at(-1); return { index: b.index, x: b.x, y: b.y }; })()`);
  expect(site).toMatchObject({ x: 40, y: 80 }); // число: как у эталона (oracle_bld: placed)
  const v = (await prov(page)).view;

  // свой незанятый раб на экране, подальше от стройки — выделить щелчком по телу
  const cands = await ev<{ i: number; x: number; y: number }[]>(page, `(() => { const t = (${W}).theo, c = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[25];
    const out = [];
    for (const m of p.men[0].singles) { if (m.building !== 0 || m.cur[0] <= 0 || m.x === 0xffff || m.workBuilding !== 0) continue; // работник без места работы
      const x = m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - c.view.x, y = m.y * 10 - c.view.y + ${WIN_Y} - 12;
      if (x > 20 && x < 600 && y > 60 && y < 540 && Math.abs(x - 320) > 100) out.push({ i: m.index, x, y }); }
    return out.slice(0, 12); })()`);
  let slave = -1;
  for (const m of cands) {
    await clickAt(page, m.x, m.y);
    const men = (await prov(page)).men;
    if (men.length === 1 && men[0] === m.i) { slave = m.i; break; }
  }
  expect(slave).toBeGreaterThan(0);
  expect((await prov(page)).view).toEqual(v); // камера не сдвинулась
  // правый щелчок по правому углу ромба следа — мир (3983, 2430): клетка (41, 81) следа, но у картинки стадии 0 там нет
  // пикселя (сверено в node: buildingAtMapCell против hit.ts buildingAt) — до правки было бы «идти»
  const C = { x: 3983, y: 2430 }; // число: мир ближнего вида, угол следа стройки (40, 80)
  await clickAt(page, C.x - v.x, C.y - v.y + WIN_Y, 'right');
  const work = () => ev<number>(page, `(() => { const p = (${W}).theo.game.state.save.game.realm.provinces.items[25];
    const all = [...p.men[0].groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0].singles];
    const m = all.find(m => m.index === ${slave}); return m ? m.workBuilding : -1; })()`);
  await expect.poll(work, { timeout: 10_000 }).toBe(site.index);
  expect(errors).toEqual([]);
});
