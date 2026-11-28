// Замечание 12, второй заход (кусок Б этапа 33): матрица случаев дальнего вида (F2) на /play.html — только мышь и клавиши
// (Playwright), снимки. Для каждого случая — ушёл ли приказ (журнал команд страницы theo.log, только чтение) и пришёл ли он
// в клетку под курсором. Клетка под курсором считается независимо от кода порта — формулой оригинала FUN_081e0510:
// точка дальнего мира → ×0x60/0x12, ×0x3c/0xc → a = ⌊(8Y + 5X)/160⌋, b = ⌊(8Y − 5X)/160⌋ → (⌊(a − b)/2⌋, a + b + 1).
//   node stages/33-feedback-3/src/repro-far2.mjs BASE TAG      (BASE — сервер: 5190 — до 3386ea7, 5189 — после)
// Итог — work/33-feedback-3/far2-<TAG>/result.json + снимки.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(join(homedir(), 'workspace/theocracy-worktrees/33-feedback-3/port/package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5189', TAG = process.argv[3] ?? 'after';
const OUT = join(homedir(), `workspace/theocracy/work/33-feedback-3/far2-${TAG}`);
mkdirSync(OUT, { recursive: true });
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const browser = await chromium.launch();
let page, errors = [];
async function open(opts = {}) {
  if (page) await page.context().close();
  const ctx = await browser.newContext({ viewport: opts.viewport ?? { width: 1000, height: 800 }, deviceScaleFactor: opts.dpr ?? 1, acceptDownloads: true });
  page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
}
const box = async () => page.locator('#screen').boundingBox();
const pt = async (x, y) => { const b = await box(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function click(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(120);
  await page.mouse.down({ button }); await page.waitForTimeout(60);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
async function drag(x0, y0, x1, y1) {
  const a = await pt(x0, y0), b = await pt(x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(120);
  await page.mouse.down(); await page.waitForTimeout(80);
  await page.mouse.move(b.x, b.y, { steps: 6 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(250);
}
const shot = n => page.locator('#screen').screenshot({ path: join(OUT, `${n}.png`) });
const st = (prov = 25) => page.evaluate(p => {
  const t = window.theo, c = t.shell.prov, P = t.game.state.save.game.realm.provinces.items[p];
  const men = P.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []).filter(m => m.cur[0] > 0 && m.doing !== 10);
  return { view: c.view, viewId: c.viewId, panel: c.panel, sel: c.selectedMen, n: t.log.length,
    men: men.map(m => ({ i: m.index, t: m.tribe, c: m.caste, x: m.x, y: m.y, b: m.building })),
    blds: P.buildings.map(b => ({ i: b.index, t: b.tribe, type: b.type, x: b.x, y: b.y })) };
}, prov);
const cmdsSince = n => page.evaluate(k => window.theo.log.slice(k).filter(e => e.type === 'command').map(e => e.command), n);
const WY = 30; // число: окно карты (0, 0x1e)
const farScr = (m, v) => ({ x: m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - v.x, y: m.y * 2 - v.y + WY }); // число: FUN_080992d0
const nearScr = (m, v) => ({ x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, y: m.y * 10 - v.y + WY - 15 }); // число: тело (15 выше ног)
/** Клетка людей под точкой экрана дальнего вида — формула FUN_081e0510 (не код порта). */
function cellUnder(sx, sy, v) {
  const X = Math.trunc(((sx + v.x) * 0x60) / 0x12), Y = Math.trunc(((sy - WY + v.y) * 0x3c) / 0xc);
  const a = Math.floor((8 * Y + 5 * X) / 160), b = Math.floor((8 * Y - 5 * X) / 160);
  return { x: Math.floor((a - b) / 2), y: a + b + 1 };
}
async function fresh() {
  await page.goto(`${BASE}/play.html?mute`);
  await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
  await click(60, 261); await page.locator('#state[data-screen="intro"]').waitFor();
  await click(464, 537);
  await page.waitForFunction(() => !!window.theo?.shell?.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(600);
}
/** Правый щелчок в (x, y); итог: команды, клетка под курсором, совпадение клетки (для одиночного manMove). */
async function order(tag, x, y) {
  const s0 = await st(curProv);
  await click(x, y, 'right');
  const cmds = await cmdsSince(s0.n);
  const want = cellUnder(x, y, s0.view);
  const mv = cmds.filter(c => c.type === 'manMove');
  const r = { at: [x, y], view: s0.view, viewId: s0.viewId, panel: s0.panel, selected: s0.sel.length, cmds: [...new Set(cmds.map(c => c.type))],
    n: cmds.length, want, got: mv.length === 1 ? { x: mv[0].x, y: mv[0].y } : null };
  if (r.got) r.cellOk = r.got.x === want.x && r.got.y === want.y;
  await shot(tag);
  console.log(tag.padEnd(14), JSON.stringify(r));
  return r;
}
let curProv = 25;
const res = {};
const SLAVE = 25; // число: каста Slave
const holdKey = async (k, ms) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); await page.waitForTimeout(200); };

await open();
// 1) мирные: раб выделен в ближнем виде щелчком → F2 → земля, постройка
await fresh();
let s = await st();
const slaveNear = s.men.find(m => m.t === 0 && m.c === SLAVE && !m.b && (() => { const q = nearScr(m, s.view); return q.x > 20 && q.x < 620 && q.y > 50 && q.y < 560; })());
const q = nearScr(slaveNear, s.view);
await click(q.x, q.y);
res.slaveSelNear = (await st()).sel;
await page.keyboard.press('F2'); await page.waitForTimeout(400);
s = await st();
const sv = s.men.find(m => m.i === slaveNear.i), sp = farScr(sv, s.view);
res['1a-ground'] = await order('1a-ground', sp.x - 40, sp.y + 10);
// постройка: точки, где под курсором своя постройка (клетка карты — след FUN_0813bde0): ищем перебором точек экрана
const bpt = await page.evaluate(async () => {
  const co = await import('/src/app/combat-orders.ts'), pi = await import('/src/app/province-input.ts');
  const t = window.theo, c = t.shell.prov, P = t.game.state.save.game.realm.provinces.items[25];
  for (let y = 80; y < 540; y += 3) for (let x = 20; x < 620; x += 3) {
    const b = co.buildingAtMapCell(P, pi.farClickCell({ x: x + c.view.x, y: y - 30 + c.view.y }));
    if (b && b.tribe === 0 && !P.men[0].singles.some(m => { const sx = m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - c.view.x, sy = m.y * 2 - c.view.y + 30; return Math.abs(sx - x) < 5 && Math.abs(sy - y) < 5; })) return { x, y, b: b.index, type: b.type };
  }
  return null;
});
res.bldPoint = bpt;
if (bpt) res['1b-building'] = await order('1b-building', bpt.x, bpt.y);
// выделение в дальнем виде: щелчок по точке раба и рамка
s = await st();
const sv2 = s.men.find(m => m.i === slaveNear.i), sp2 = farScr(sv2, s.view);
await click(sp2.x + 30, sp2.y + 30); // промах — снять выделение
res.missClearsSel = (await st()).sel.length === 0;
await click(sp2.x, sp2.y - 1); // точно в точку
res.clickSelFar = (await st()).sel;
res['1c-clickSel'] = await order('1c-clickSel', sp2.x - 40, sp2.y + 10);
await click(sp2.x + 30, sp2.y + 30);
s = await st();
const sp3 = farScr(s.men.find(m => m.i === slaveNear.i), s.view);
await drag(sp3.x - 5, sp3.y - 6, sp3.x + 5, sp3.y + 5);
res.boxSelFar = (await st()).sel;
res['1d-boxSel'] = await order('1d-boxSel', sp3.x - 40, sp3.y + 10);

// 2) воины без врагов: рамка в ближнем → F2 → земля
await fresh();
await drag(160, 180, 300, 365);
res.warriorsSel = (await st()).sel.length;
await page.keyboard.press('F2'); await page.waitForTimeout(400);
res['2-warriors'] = await order('2-warriors', 120, 300);
await page.waitForTimeout(3000);

// 3) камера сдвинута: один раб, стрелки и край экрана в дальнем виде; у края карты
await fresh();
s = await st();
const sl = s.men.find(m => m.t === 0 && m.c === SLAVE && !m.b && (() => { const z = nearScr(m, s.view); return z.x > 20 && z.x < 620 && z.y > 50 && z.y < 560; })());
const z = nearScr(sl, s.view); await click(z.x, z.y);
await page.keyboard.press('F2'); await page.waitForTimeout(400);
res['3a-cam0'] = await order('3a-cam0', 300, 300);
await holdKey('ArrowRight', 1200); await holdKey('ArrowDown', 800);
res['3b-arrows'] = await order('3b-arrows', 400, 250);
{ const p = await pt(799, 300); await page.mouse.move(p.x, p.y); await page.waitForTimeout(1200); }
res['3c-edgeScroll'] = await order('3c-edgeScroll', 200, 400);
await holdKey('ArrowLeft', 5000); await holdKey('ArrowUp', 5000);
res.camTopLeft = (await st()).view;
res['3d-mapCorner'] = await order('3d-mapCorner', 30, 60);
await holdKey('ArrowRight', 9000); await holdKey('ArrowDown', 9000);
res.camBottomRight = (await st()).view;
res['3e-mapCorner2'] = await order('3e-mapCorner2', 600, 560);
// 4) размер карты: окно дальнего вида против мира (камера у краёв — выше; ширина окна 640 / 800)
// 5) области панелей: боковая (x 700), верхняя полоса (y 10), низ (y 590); боковая скрыта (пробел) — x 700 по полю
res['5a-sidePanel'] = await order('5a-sidePanel', 700, 300);
res['5b-topBar'] = await order('5b-topBar', 400, 10);
res['5c-bottom'] = await order('5c-bottom', 300, 590);
await page.keyboard.press(' '); await page.waitForTimeout(1500); // кнопка sp (пробел) — убрать боковую панель
res.panelHidden = !(await st()).panel;
res['5d-sideHidden'] = await order('5d-sideHidden', 700, 300);
await page.keyboard.press(' '); await page.waitForTimeout(150); // посреди выезда
res['5e-midSlide'] = await order('5e-midSlide', 500, 300);
await page.waitForTimeout(1500);
// 8) правая кнопка: только нажатие (без отпускания) — уходит ли приказ; протяжка правой; contextmenu
{
  const s0 = await st(); const a = await pt(250, 250), b = await pt(320, 320);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(100);
  await page.mouse.down({ button: 'right' }); await page.waitForTimeout(150);
  const onDown = (await cmdsSince(s0.n)).map(c => [c.type, c.x, c.y]);
  await page.mouse.move(b.x, b.y, { steps: 5 }); await page.waitForTimeout(100);
  await page.mouse.up({ button: 'right' }); await page.waitForTimeout(150);
  const all = (await cmdsSince(s0.n)).map(c => [c.type, c.x, c.y]);
  res['8-rightDown'] = { onDown, afterUp: all, want: cellUnder(250, 250, s0.view) };
  res['8-contextmenu'] = await page.evaluate(() => { const c = document.getElementById('screen'); const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); c.dispatchEvent(e); return e.defaultPrevented; });
  console.log('8', JSON.stringify(res['8-rightDown']), 'contextmenu подавлен:', res['8-contextmenu']);
}

// 6) canvas не 800×600: окно 700×520 (canvas уменьшен CSS) и DPR 2
for (const [tag, o] of [['6a-narrow', { viewport: { width: 700, height: 800 } }], ['6b-dpr2', { viewport: { width: 1000, height: 800 }, dpr: 2 }], ['6c-big', { viewport: { width: 1800, height: 1300 } }]]) {
  await open(o);
  await fresh();
  res[`${tag}-canvas`] = await box();
  s = await st();
  const m = s.men.find(x => x.t === 0 && x.c === SLAVE && !x.b && (() => { const w = nearScr(x, s.view); return w.x > 20 && w.x < 620 && w.y > 50 && w.y < 560; })());
  const w = nearScr(m, s.view); await click(w.x, w.y);
  await page.keyboard.press('F2'); await page.waitForTimeout(400);
  res[tag] = await order(tag, 333, 277);
  s = await st();
  const f = farScr(s.men.find(x => x.i === m.i), s.view);
  await click(f.x + 30, f.y + 30); await click(f.x, f.y - 1);
  res[`${tag}-clickSel`] = (await st()).sel;
}
res.errors = errors;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(res, null, 1));
await browser.close();
