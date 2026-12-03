// Этап 51, кусок Я, критерий 15 — вводом на /play.html (мышь и клавиши, как играет человек; классический режим 800×600). Крючок
// theo — только чтение. Сохранение — start.tsg сцены ya-m2 эталона (= after.tsg сцены b-m2 этапа 41: М2 выполнена, деревня 26 у
// игрока, 30 хозяев ягуаров с ягуарами в отрядах; work/51-verify-tails-2/ya/spells, ya_oracle.py; нет — пропуск). Как у эталона:
//  Load → правый щелчок по городу 26 на карте Realm → внутри: щелчок по ягуару отряда (выделяется один), F2, правый щелчок по
//  земле на 40+ клеток ниже — ягуар бежит, дальше 15 клеток от хозяина разворачивается и возвращается к нему (FollowMaster, ветка
//  отряда); щелчок по хозяину (дальний вид), правый щелчок далеко — хозяин уходит, его ягуары идут следом и держатся рядом.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const WORK = process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');
const START = join(WORK, '51-verify-tails-2/ya/spells/ya-m2/start.tsg');
const W = 'window';
const PROV = 26, TOWN26 = [499, 357]; // число: деревня М2 и её город на карте Realm (late_oracle.py towns)
const MOJAGUAR = 29, JAGUAR = 2, MAXD = 15; // число: касты хозяина ягуаров и ягуара; JAGUARMAXDISTANCE (selap [Man])
const WIN_Y = 30; // число: окно карты провинции — с y = 30
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(120);
  await page.mouse.down({ button }); await page.waitForTimeout(60);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
/** FUN_080add00: dy = |Δy|/2, |dx − dy| + min(dx, dy). */
const cdist = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y) >> 1;
  return Math.abs(dx - dy) + Math.min(dx, dy);
};
type M = { index: number; x: number; y: number; dx: number; dy: number };
/** Отряды хозяев ягуаров 26 (хозяин и его ягуары: клетка и цель-точка), вид, выделенные. */
const look = (page: Page) => ev<{ squads: { lead: M; jag: M[] }[]; view: { x: number; y: number }; sel: number[] }>(page,
  `(() => { const t = (${W}).theo, p = t.game.state.save.game.realm.provinces.items[${PROV}];
    const f = m => { const mv = m.combat && m.combat.mv; return { index: m.index, x: m.x, y: m.y, dx: mv ? mv.destX : -1, dy: mv ? mv.destY : -1 }; };
    const squads = p.men[0].groups.filter(g => g.leader.caste === ${MOJAGUAR} && g.leader.cur[0] > 0)
      .map(g => ({ lead: f(g.leader), jag: g.members.filter(m => m.caste === ${JAGUAR} && m.cur[0] > 0).map(f) })).filter(q => q.jag.length);
    return { squads, view: t.shell.prov ? t.shell.prov.view : { x: 0, y: 0 }, sel: t.shell.prov ? t.shell.prov.selectedMen : [] }; })()`);
const near = (m: { x: number; y: number }, v: { x: number; y: number }) => ({ x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, y: m.y * 10 - v.y + WIN_Y - 12 }); // число: ступни − 12 (фигура)
const far = (m: { x: number; y: number }, v: { x: number; y: number }) => ({ x: 6 * m.x - (m.y & 1 ? 3 : 0) + 3 - v.x, y: 2 * m.y - 1 - v.y + WIN_Y }); // число: середина рамки 4×4 (FUN_080992d0)
const onMap = (p: { x: number; y: number }) => p.x > 40 && p.x < 600 && p.y > 80 && p.y < 540;

async function loadAndEnter(page: Page, info: TestInfo) {
  const file = info.outputPath('ya-m2.tsg');
  writeFileSync(file, readFileSync(START));
  let navs = 0;
  page.on('framenavigated', f => { if (f === page.mainFrame()) navs++; });
  for (let k = 0; k < 6; k++) { // прогрев: vite дособирает зависимости и перезагружает страницу
    await page.goto('/play.html?mute');
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await page.evaluate(async () => { for (const u of ['/src/view/province/index.ts', '/src/combat/index.ts', '/src/magic/index.ts']) await import(/* @vite-ignore */ u); });
    const n = navs;
    await page.waitForTimeout(5000);
    if (navs === n) break;
  }
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await clickAt(page, TOWN26[0], TOWN26[1], 'right');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov && (${W}).theo.shell.prov.view !== undefined`), { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(1500);
}

test.skip(!existsSync(START), 'нет записи сцены ya-m2 (work/51-verify-tails-2/ya)');

test('кр. 15: ягуар отряда, посланный далеко, возвращается к хозяину; хозяин уходит — ягуары следом', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadAndEnter(page, info);
  // отряд на экране ближнего вида, ближе всего к середине
  const l0 = await look(page);
  const sq = l0.squads.filter(q => onMap(near(q.lead, l0.view)) && q.jag.every(j => onMap(near(j, l0.view))))
    .sort((a, b) => { const pa = near(a.lead, l0.view), pb = near(b.lead, l0.view); return Math.abs(pa.x - 320) + Math.abs(pa.y - 300) - Math.abs(pb.x - 320) - Math.abs(pb.y - 300); })[0];
  expect(sq, 'отряд хозяина ягуаров на экране').toBeTruthy();
  const lead = sq.lead.index;
  // 1) щелчок по ягуару — выделен он один (подчинённый без командира, FUN_081c03f0)
  let jag = -1;
  for (const j of sq.jag) {
    for (const [dx, dy] of [[0, 0], [0, -8], [0, 6], [-4, -14], [6, -4]]) {
      const l = await look(page), m = l.squads.flatMap(q => q.jag).find(x => x.index === j.index)!, p = near(m, l.view);
      await clickAt(page, p.x + dx, p.y + dy);
      if (JSON.stringify((await look(page)).sel) === JSON.stringify([j.index])) { jag = j.index; break; }
    }
    if (jag >= 0) break;
  }
  expect(jag, 'ягуар выделен один').toBeGreaterThan(0);
  // 2) F2, правый щелчок по земле на 42 строки ниже (≈ 21 клетка от хозяина) — ягуар бежит
  await page.keyboard.press('F2'); await page.waitForTimeout(1500);
  const lj = await look(page), jm = lj.squads.flatMap(q => q.jag).find(x => x.index === jag)!;
  const goal = { x: jm.x, y: jm.y + 42 }; // число: 42 строки людей вниз
  const gp = far(goal, lj.view);
  expect(onMap(gp), `цель на экране ${JSON.stringify(gp)}`).toBe(true);
  // замер по кадрам страницы (requestAnimationFrame — тот же цикл, что у игры): дальность ягуара от хозяина в каждом кадре, пока
  // цель-точка не станет клеткой хозяина. Опрос из теста отстаёт на сотни мс — ягуар успевает шагнуть назад (было: 15 вместо 16)
  await page.evaluate(([prov, lead, jag, mo]) => {
    const w = window as never as { __jag: { max: number; at: number | null }; theo: { game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: { index: number; caste: number; x: number; y: number }; members: { index: number; x: number; y: number; combat?: { mv?: { destX: number; destY: number } } }[] }[] }[] }[] } } } } } } } };
    const cd = (a: { x: number; y: number }, b: { x: number; y: number }) => { const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y) >> 1; return Math.abs(dx - dy) + Math.min(dx, dy); }; // FUN_080add00
    w.__jag = { max: 0, at: null };
    const f = () => {
      const g = w.theo.game.state.save.game.realm.provinces.items[prov].men[0].groups.find(x => x.leader.index === lead && x.leader.caste === mo);
      const j = g?.members.find(m => m.index === jag), mv = j?.combat?.mv;
      if (g && j) {
        const d = cd(j, g.leader);
        if (mv && mv.destX === g.leader.x && mv.destY === g.leader.y) w.__jag.at = d; else w.__jag.max = Math.max(w.__jag.max, d);
      }
      if (w.__jag.at === null) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }, [PROV, lead, jag, MOJAGUAR] as const);
  await clickAt(page, gp.x, gp.y, 'right');
  const where = async () => { const l = await look(page); const q = l.squads.find(s => s.lead.index === lead)!; return { j: q.jag.find(x => x.index === jag)!, lead: q.lead, all: q.jag }; };
  await expect.poll(async () => { const w = await where(); return w.j.dx === goal.x && w.j.dy === goal.y || cdist(w.j, w.lead) > MAXD; }, { timeout: 20_000 }).toBe(true);
  // дальше 15 клеток — FollowMaster: цель — клетка хозяина; ягуар возвращается
  await expect.poll(async () => { const w = await where(); return w.j.dx === w.lead.x && w.j.dy === w.lead.y; }, { timeout: 30_000, message: 'отозван к хозяину' }).toBe(true);
  await expect.poll(() => ev<number | null>(page, `(${W}).__jag.at`), { timeout: 5_000 }).not.toBeNull();
  const turned = await ev<{ max: number; at: number }>(page, `(${W}).__jag`);
  // ушёл дальше JAGUARMAXDISTANCE до отзыва (кадр шага за 15 клеток или кадр отзыва) — и только тогда отозван
  expect(Math.max(turned.max, turned.at), JSON.stringify(turned)).toBeGreaterThan(MAXD);
  await expect.poll(async () => { const w = await where(); return cdist(w.j, w.lead); }, { timeout: 40_000, message: 'вернулся к хозяину' }).toBeLessThanOrEqual(3);
  // 3) щелчок по хозяину (дальний вид), правый щелчок на 46 строк ниже — уходит, ягуары следом
  const ll = await look(page), lm = ll.squads.find(s => s.lead.index === lead)!.lead, lp = far(lm, ll.view);
  await clickAt(page, lp.x, lp.y);
  expect((await look(page)).sel).toContain(lead);
  const lgoal = { x: lm.x, y: lm.y + 46 }; // число: 46 строк людей вниз
  const lgp = far(lgoal, ll.view);
  expect(onMap(lgp)).toBe(true);
  await clickAt(page, lgp.x, lgp.y, 'right');
  await expect.poll(async () => { const w = await where(); return cdist(w.lead, lgoal); }, { timeout: 60_000, message: 'хозяин дошёл' }).toBeLessThanOrEqual(2);
  await expect.poll(async () => { const w = await where(); return Math.max(...w.all.map(j => cdist(j, w.lead))); }, { timeout: 40_000, message: 'ягуары рядом с хозяином' }).toBeLessThanOrEqual(MAXD);
  await page.locator('#screen').screenshot({ path: info.outputPath('ya-m2-end.png') });
  expect(errors).toEqual([]);
});
