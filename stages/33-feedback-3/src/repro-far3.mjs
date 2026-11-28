// Замечание 12, третий заход (кусок Б этапа 33): ещё случаи дальнего вида на /play.html — только мышь и клавиши (Playwright),
// снимки. «Приказ ушёл / нет» — журнал команд страницы theo.log (только чтение); клетка приказа — против формулы оригинала
// FUN_081e0510 для дальнего и ближнего вида (не кода порта). Видимость врага — theo.orderCtx(p).sight (только чтение).
//   node stages/33-feedback-3/src/repro-far3.mjs BASE TAG    → work/33-feedback-3/far3-<TAG>/result.json + снимки
// Случаи: А — выделение в ближнем (герой щелчком / рамкой, группа рамкой) → F2 → правый по земле и по врагу; герой щелчком
// уже в дальнем. Б — выделение клавишами (Alt + f — бойцы, Ctrl + 1 / Alt + 1 — группа) → F2 → правый. В — Shift/Ctrl/Alt + F2,
// Shift/Ctrl/Alt + правый. Г — правый сразу после F2 / F1 (0, 50, 100, 300 мс). Д — своя мирная 25 и чужая 32 в бою.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(join(homedir(), 'workspace/theocracy-worktrees/33-feedback-3/port/package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5189', TAG = process.argv[3] ?? 'after';
const OUT = join(homedir(), `workspace/theocracy/work/33-feedback-3/far3-${TAG}`);
mkdirSync(OUT, { recursive: true });
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, acceptDownloads: true });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function click(x, y, button = 'left', mods = []) {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  for (const k of mods) await page.keyboard.down(k);
  await page.mouse.down({ button }); await page.waitForTimeout(50); await page.mouse.up({ button });
  for (const k of mods) await page.keyboard.up(k);
  await page.waitForTimeout(150);
}
async function drag(x0, y0, x1, y1) { const a = await pt(x0, y0), b = await pt(x1, y1); await page.mouse.move(a.x, a.y); await page.waitForTimeout(100); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); }
const shot = n => page.locator('#screen').screenshot({ path: join(OUT, `${n}.png`) });
let P = 25;
const st = () => page.evaluate(p => {
  const t = window.theo, c = t.shell.prov, Q = t.game.state.save.game.realm.provinces.items[p];
  const sight = t.orderCtx?.(p)?.sight;
  const men = Q.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []).filter(m => m.cur[0] > 0 && m.doing !== 10);
  return { view: c.view, viewId: c.viewId, sel: c.selectedMen, n: t.log.length,
    men: men.map(m => ({ i: m.index, t: m.tribe, c: m.caste, x: m.x, y: m.y, b: m.building, seen: sight ? sight(m) !== 2 : true })) };
}, P);
const cmdsSince = n => page.evaluate(k => window.theo.log.slice(k).filter(e => e.type === 'command').map(e => e.command), n);
const WY = 30; // число: окно карты (0, 0x1e)
const farScr = (m, v) => ({ x: m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - v.x, y: m.y * 2 - v.y + WY }); // число: FUN_080992d0
const nearScr = (m, v) => ({ x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, y: m.y * 10 - v.y + WY - 15 }); // число: тело
function cellAt(sx, sy, v, far) { // FUN_081e0510
  let X = sx + v.x, Y = sy - WY + v.y;
  if (far) { X = Math.trunc((X * 0x60) / 0x12); Y = Math.trunc((Y * 0x3c) / 0xc); }
  const a = Math.floor((8 * Y + 5 * X) / 160), b = Math.floor((8 * Y - 5 * X) / 160);
  return { x: Math.floor((a - b) / 2), y: a + b + 1 };
}
const inWin = (q, w = 640) => q.x > 8 && q.x < w - 8 && q.y > 45 && q.y < 565;
async function order(tag, x, y, mods = [], extra = {}) {
  const s0 = await st();
  await click(x, y, 'right', mods);
  const cmds = await cmdsSince(s0.n);
  const mv = cmds.filter(c => c.type === 'manMove');
  const r = { at: [x, y], mods, viewId: s0.viewId, selected: s0.sel.length, cmds: [...new Set(cmds.map(c => c.type))], n: cmds.length, ...extra };
  if (mv.length === 1) { const far = cellAt(x, y, s0.view, true), near = cellAt(x, y, s0.view, false); r.cell = { x: mv[0].x, y: mv[0].y }; r.cellIs = mv[0].x === far.x && mv[0].y === far.y ? 'far' : mv[0].x === near.x && mv[0].y === near.y ? 'near' : 'other'; }
  await shot(tag);
  console.log(tag.padEnd(18), JSON.stringify(r));
  return r;
}
async function fresh() {
  P = 25;
  await page.goto(`${BASE}/play.html?mute`);
  await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
  await click(60, 261); await page.locator('#state[data-screen="intro"]').waitFor();
  await click(464, 537);
  await page.waitForFunction(() => !!window.theo?.shell?.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(600);
}
const res = {};
const FIGHTERS = [26, 6, 1, 33, 34, 35]; // число: касты Swordsman, Archer, Spearman и герои (CASTES)
const HEROES = [33, 34, 35]; // число: Swordsman_Hero, Spearman_Hero, Archer_Hero
const clearSel = async () => { await click(600, 520); }; // число: пустое место окна карты
const ground = s => ({ x: 120, y: 300 }); // число: поле левее воинов (дальний вид)

// ---------------- Д1: своя мирная 25 ----------------
await fresh();
let s = await st();
const heroes = s.men.filter(m => m.t === 0 && HEROES.includes(m.c) && inWin(nearScr(m, s.view)));
const one = heroes[0] ?? s.men.find(m => m.t === 0 && FIGHTERS.includes(m.c) && inWin(nearScr(m, s.view)));
res.one = one;
// А1: герой щелчком в ближнем → F2 → земля
{ const q = nearScr(one, s.view); await click(q.x, q.y); }
res.A1sel = (await st()).sel;
await page.keyboard.press('F2'); await page.waitForTimeout(300);
res.A1 = await order('A1-click-near', 120, 300);
// А2: другой стоящий боец рамкой в ближнем (новая партия) → F2 → земля
await fresh(); s = await st();
const two = s.men.find(m => m.t === 0 && FIGHTERS.includes(m.c) && m.i !== one.i && inWin(nearScr(m, s.view)) && !s.men.some(o => o.i !== m.i && Math.abs(o.x - m.x) <= 1 && Math.abs(o.y - m.y) <= 3));
res.two = two;
{ const q = nearScr(two ?? one, s.view); await drag(q.x - 12, q.y - 22, q.x + 12, q.y + 20); }
res.A2sel = (await st()).sel;
await page.keyboard.press('F2'); await page.waitForTimeout(300);
res.A2 = await order('A2-box-near', 140, 320);
// А-сравнение: герой щелчком уже в дальнем виде (сначала стоит — дождаться)
await fresh(); await page.keyboard.press('F2'); await page.waitForTimeout(300);
s = await st(); { const f = farScr(s.men.find(m => m.i === one.i), s.view); await click(f.x, f.y - 1); }
res.Afar = { sel: (await st()).sel };
res.AfarOrder = await order('A-click-far', 160, 330);
// Б: клавиши — Alt + f (бойцы, набор 7), Ctrl + 1 / Alt + 1 (группа)
await fresh();
await page.keyboard.press('Alt+f'); await page.waitForTimeout(200);
res.Bkeysel = (await st()).sel.length;
await page.keyboard.press('F2'); await page.waitForTimeout(300);
res.B1 = await order('B1-altf', 100, 350);
await fresh();
await drag(160, 180, 300, 365); res.Bbox = (await st()).sel.length;
await page.keyboard.press('Control+1'); await page.waitForTimeout(200); await clearSel();
res.BafterClear = (await st()).sel.length;
await page.keyboard.press('Alt+1'); await page.waitForTimeout(200); res.Brecall = (await st()).sel.length;
await page.keyboard.press('F2'); await page.waitForTimeout(300);
res.B2 = await order('B2-group', 100, 380);
// В: модификаторы при F2 и при правом щелчке (выделены 24 воина рамкой)
await fresh(); await drag(160, 180, 300, 365);
for (const [k, tag] of [['Shift+F2', 'shift'], ['Control+F2', 'ctrl'], ['Alt+F2', 'alt']]) {
  await page.keyboard.press('F1'); await page.waitForTimeout(300);
  await page.keyboard.press(k); await page.waitForTimeout(300);
  res[`V-${tag}F2`] = (await st()).viewId;
}
await page.keyboard.press('F1'); await page.waitForTimeout(200); await page.keyboard.press('F2'); await page.waitForTimeout(300);
for (const m of [['Shift'], ['Control'], ['Alt']]) res[`V-${m[0]}Right`] = await order(`V-${m[0]}-right`, 110, 400, m);
// Г: правый сразу после переключения вида (0, 50, 100, 300 мс), F2 и F1 — выделен один (клетка приказа = клетка щелчка)
await fresh(); s = await st(); { const q = nearScr(s.men.find(m => m.i === one.i), s.view); await click(q.x, q.y); }
res.Gsel = (await st()).sel;
for (const [to, back] of [['F2', 'F1'], ['F1', 'F2']]) for (const ms of [0, 50, 100, 300]) {
  await page.keyboard.press(back); await page.waitForTimeout(400);
  const p = await pt(300, 300); await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  const s0 = await st();
  await page.keyboard.press(to);
  if (ms) await page.waitForTimeout(ms);
  await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(150);
  const s1 = await st();
  const cmds = await cmdsSince(s0.n); const mv = cmds.filter(c => c.type === 'manMove');
  const far = cellAt(300, 300, s1.view, true), near = cellAt(300, 300, s1.view, false), nearOld = cellAt(300, 300, s0.view, false), farOld = cellAt(300, 300, s0.view, true);
  const c = mv[0], is = !c ? 'нет приказа' : (s1.viewId === 1 ? (c.x === far.x && c.y === far.y ? 'новый вид' : c.x === nearOld.x && c.y === nearOld.y ? 'старый вид' : 'другое') : (c.x === near.x && c.y === near.y ? 'новый вид' : c.x === farOld.x && c.y === farOld.y ? 'старый вид' : 'другое'));
  res[`G-${to}-${ms}`] = { viewNow: s1.viewId, n: mv.length, cellIs: is };
  console.log(`G ${to} +${ms}мс`, JSON.stringify(res[`G-${to}-${ms}`]));
}

// ---------------- Д2: чужая 32 в бою (высадка) ----------------
await page.goto(`${BASE}/?view=play&state=built/land-gates-32&modules=${ALL}`);
await page.locator('#status').filter({ hasText: 'открыто' }).waitFor({ timeout: 120_000 });
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
const file = join(OUT, 'land.tsg'); await dl.saveAs(file);
await page.goto(`${BASE}/play.html?mute`);
await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
await page.locator('#open-tsg').setInputFiles(file); await page.waitForTimeout(500);
await click(43, 291); await click(400, 156);
await page.locator('#state[data-screen="realm"]').waitFor({ timeout: 30_000 });
P = 32;
const town = await page.evaluate(p => { const f = window.theo.game.state.save.game.realm.crosses.items.find(c => c.province === p).fields; return { x: f[0], y: f[1] + 23 }; }, P); // число: верх карты Realm
await click(town.x, town.y, 'right');
await page.waitForFunction(() => !!window.theo?.shell?.prov, null, { timeout: 60_000 }); await page.waitForTimeout(500);
// ближний вид: докрутить вверх до своих, выделить рамкой (группа) и щелчком (один)
s = await st();
for (let k = 0; k < 30 && s.men.filter(m => m.t === 0).some(m => nearScr(m, s.view).y < 60); k++) { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(200); await page.keyboard.up('ArrowUp'); await page.waitForTimeout(100); s = await st(); }
await page.keyboard.press('Alt+m'); await page.waitForTimeout(200); // Alt + m — все бойцы (набор 0xc, этап 31/34)
res.D2box = (await st()).sel.length;
await page.keyboard.press('F2'); await page.waitForTimeout(300);
s = await st();
const foes = s.men.filter(m => m.t !== 0 && m.t !== 9).map(m => ({ ...m, q: farScr(m, s.view) })).filter(m => inWin(m.q));
const seen = foes.find(m => m.seen), fog = foes.find(m => !m.seen);
res.D2foes = { inWindow: foes.length, seen: foes.filter(m => m.seen).length };
if (seen) res.D2seen = await order('D2-foe-seen', seen.q.x, seen.q.y - 1);
if (fog) res.D2fog = await order('D2-foe-fog', fog.q.x, fog.q.y - 1);
// ни одного видимого в окне — подвести к врагу: приказ по земле к ближайшему, ждать, пока увидят
if (!seen && foes.length) {
  res.D2ground = await order('D2-ground', Math.round((foes[0].q.x + 200) / 2), Math.round((foes[0].q.y + 200) / 2));
  for (let k = 0; k < 40; k++) { await page.waitForTimeout(1000); s = await st(); if (s.men.some(m => m.t !== 0 && m.t !== 9 && m.seen && inWin(farScr(m, s.view)))) break; }
  const f2 = s.men.filter(m => m.t !== 0 && m.t !== 9 && m.seen).map(m => ({ ...m, q: farScr(m, s.view) })).find(m => inWin(m.q));
  if (f2) res.D2seenLater = await order('D2-foe-seen-later', f2.q.x, f2.q.y - 1);
}
// один щелчком по своей точке в дальнем виде → по врагу и по земле
await clearSel();
s = await st();
const o1 = s.men.filter(m => m.t === 0).map(m => ({ ...m, q: farScr(m, s.view) })).find(m => inWin(m.q));
if (o1) { await click(o1.q.x, o1.q.y - 1); res.D2oneSel = (await st()).sel; }
s = await st();
const f3 = s.men.filter(m => m.t !== 0 && m.t !== 9 && m.seen).map(m => ({ ...m, q: farScr(m, s.view) })).find(m => inWin(m.q));
if (f3) res.D2one = await order('D2-one-foe', f3.q.x, f3.q.y - 1);
res.D2oneGround = await order('D2-one-ground', 300, 300);
res.errors = errors;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(res, null, 1));
await browser.close();
